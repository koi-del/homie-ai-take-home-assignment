import type {
  AgentTurnMode,
  AgentTurnResult,
  ChatRequest,
  ConversationState,
  ListingRecommendation,
  RelaxationOption,
  StateChange,
  TurnAnalysis,
} from "@/lib/agent/contracts";
import type { AgentStreamEvent } from "@/lib/agent/stream";
import { chatRequestSchema, conversationStateSchema } from "@/lib/agent/schemas";
import {
  createInitialConversationState,
  mergeConversationState,
} from "@/lib/agent/state";
import type { NormalizedListing } from "@/lib/listings/types";
import { conceptGuidance } from "./knowledge";
import { commuteGuidance, sensitiveRequestGuidance } from "./policies";
import { listingQuestionGuidance } from "./policies";
import type { AgentModelProvider } from "./provider/types";
import {
  diagnoseNoMatches,
  recommendationForListing,
  recommendationClosestToMrt,
  recommendHomeTypeAlternatives,
  recommendListings,
} from "./retrieval";

type DerivedStateUpdate = {
  state: ConversationState;
  changes: StateChange[];
};

type PreparedTurn = {
  request: ChatRequest;
  analysis: TurnAnalysis;
  effectiveIntent: TurnAnalysis["intent"];
  responseLanguage: TurnAnalysis["language"];
  mode: AgentTurnMode;
  state: ConversationState;
  stateChanges: StateChange[];
  recommendations: ListingRecommendation[];
  tradeoffRecommendations: ListingRecommendation[];
  relaxationOptions: RelaxationOption[];
  clarificationQuestion?: string | null;
  additionalGuidance: string[];
};

type StreamEmitter = (event: AgentStreamEvent) => void;

function detectResponseLanguage(
  message: string,
  modelLanguage: TurnAnalysis["language"],
): TurnAnalysis["language"] {
  const hasHanCharacters = /[\u3400-\u9fff]/u.test(message);
  const hasLatinCharacters = /[a-z]/iu.test(message);

  if (hasHanCharacters && hasLatinCharacters) return "mixed";
  if (hasHanCharacters) return "zh";
  if (hasLatinCharacters) return "en";
  return modelLanguage;
}

function modeForIntent(intent: TurnAnalysis["intent"]): AgentTurnMode {
  switch (intent) {
    case "clarify":
      return "clarification";
    case "search":
      return "recommendations";
    case "listing_followup":
      return "listing_followup";
    case "concept_explanation":
      return "explanation";
    case "tradeoff":
      return "tradeoff";
    case "sensitive_request":
      return "sensitive";
    case "reset":
      return "reset";
  }
}

function authorizesBestEffortRecommendation(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  return [
    /just\s+show\s+me/i,
    /whatever\s+you\s+think/i,
    /you\s+(?:decide|choose|pick)/i,
    /up\s+to\s+you/i,
    /surprise\s+me/i,
    /你来决定/u,
    /你觉得最好/u,
    /随便推荐/u,
    /帮我选/u,
  ].some((pattern) => pattern.test(normalized));
}

function canRecommendWithOpenHomeType(
  message: string,
  state: ConversationState,
  analysis: TurnAnalysis,
): boolean {
  const hasSearchAnchor = state.maxRent !== undefined &&
    (state.areas.length > 0 || Boolean(state.destination));
  const homeTypeIsOpen = !state.listingType && !state.roomType;
  return authorizesBestEffortRecommendation(message) &&
    analysis.needsClarification &&
    homeTypeIsOpen &&
    hasSearchAnchor;
}

function asksForHomeTypeComparison(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  const mentionsWholeUnit = /whole\s+(?:flat|unit|place)|entire\s+(?:flat|unit|place)|整套|整租/u.test(normalized);
  const mentionsMasterRoom = /master\s+room|主人房/u.test(normalized);
  return mentionsWholeUnit && mentionsMasterRoom;
}

function hasSearchableBrief(state: ConversationState): boolean {
  return state.maxRent !== undefined &&
    (state.areas.length > 0 || Boolean(state.destination)) &&
    state.propertyTypes.length > 0;
}

function resetState(current: ConversationState): DerivedStateUpdate {
  const initial = createInitialConversationState();
  if (JSON.stringify(current) === JSON.stringify(initial)) {
    return { state: initial, changes: [] };
  }

  const state = {
    ...initial,
    revision: current.revision + 1,
  };

  return {
    state: conversationStateSchema.parse(state),
    changes: [{
      field: "conversation",
      operation: "derived",
      previous: current,
      current: state,
    }],
  };
}

function rememberEvidence(
  input: ConversationState,
  recommendations: ListingRecommendation[],
  selectedListingId: string | undefined,
  rememberRecommendationIds: boolean,
  existingChanges: StateChange[],
): DerivedStateUpdate {
  const state = structuredClone(input);
  const changes: StateChange[] = [];
  const ids = recommendations.map((listing) => listing.id);

  if (
    rememberRecommendationIds &&
    JSON.stringify(state.lastRecommendedListingIds) !== JSON.stringify(ids)
  ) {
    const previous = state.lastRecommendedListingIds;
    state.lastRecommendedListingIds = ids;
    changes.push({
      field: "lastRecommendedListingIds",
      operation: "derived",
      previous,
      current: ids,
    });
  }

  if (selectedListingId && state.selectedListingId !== selectedListingId) {
    const previous = state.selectedListingId;
    state.selectedListingId = selectedListingId;
    changes.push({
      field: "selectedListingId",
      operation: "derived",
      previous,
      current: selectedListingId,
    });
  }

  if (changes.length && existingChanges.length === 0) {
    state.revision += 1;
  }

  return {
    state: conversationStateSchema.parse(state),
    changes,
  };
}

function relaxationGuidance(options: RelaxationOption[]): string[] {
  if (!options.length) {
    return [
      "No exact match was found, and relaxing one captured constraint at a time still produced no listing. Ask which requirement can change.",
    ];
  }

  return [
    "No exact match was found. Do not present near-matches as exact matches.",
    "These deterministic one-constraint relaxations produce results: " +
      options
        .map(
          (option) =>
            `${option.label} (${option.availableCount} available, +${option.addedCount}, ${option.cost} cost, preview IDs: ${option.recommendations.map((listing) => listing.id).join(", ") || "none"})`,
        )
        .join("; ") +
      ". Explain what the user gives up and what the additional choices provide.",
  ];
}

function recommendationsFromRelaxations(
  options: RelaxationOption[],
): ListingRecommendation[] {
  const seen = new Set<string>();
  return options
    .flatMap((option) => option.recommendations)
    .filter((listing) => {
      if (seen.has(listing.id)) return false;
      seen.add(listing.id);
      return true;
    })
    .slice(0, 5);
}

function fallbackMessage(input: {
  mode: AgentTurnMode;
  language: TurnAnalysis["language"];
  clarificationQuestion?: string | null;
  recommendations: ListingRecommendation[];
  relaxationOptions: RelaxationOption[];
}): string {
  const chinese = input.language === "zh" || input.language === "mixed";

  if (input.mode === "clarification") {
    return input.clarificationQuestion ??
      (chinese
        ? "为了更准确地推荐，请告诉我你的月租预算，以及你想租单间还是整套房。"
        : "To narrow this down, what is your monthly budget and do you need a room or a whole unit?");
  }

  if (input.mode === "recommendations") {
    if (!input.recommendations.length) {
      return chinese
        ? "目前没有完全符合全部条件的房源。你可以选择调整一个条件，我会立即重新检索。"
        : "There is no exact match for every current constraint. Choose one condition to relax and I can search again.";
    }

    const summary = input.recommendations
      .slice(0, 3)
      .map(
        (listing) =>
          `${listing.id} ${listing.area} S$${listing.monthlyRentSgd.toLocaleString()}`,
      )
      .join("；");
    return chinese
      ? `找到 ${input.recommendations.length} 个匹配房源。优先可看：${summary}。详情卡片中列出了匹配理由和数据提示。`
      : `I found ${input.recommendations.length} matches. Start with: ${summary}. The listing cards show the evidence and caveats.`;
  }

  if (input.mode === "listing_followup") {
    const listing = input.recommendations[0];
    if (!listing) {
      return chinese
        ? "我无法确定你指的是哪一个房源，请提供房源编号或说明是第几个推荐。"
        : "I could not identify the listing. Please give its ID or say which recommendation you mean.";
    }
    return chinese
      ? `${listing.id} 位于 ${listing.area}，月租 S$${listing.monthlyRentSgd.toLocaleString()}。我只会根据房源卡片中已提供的信息回答；未提供的信息需要向发布者确认。`
      : `${listing.id} is in ${listing.area} at S$${listing.monthlyRentSgd.toLocaleString()} per month. I can only confirm facts present in the listing; missing details need to be checked with the advertiser.`;
  }

  if (input.mode === "tradeoff") {
    const options = input.relaxationOptions
      .map((option) => `${option.label} (${option.availableCount})`)
      .join("；");
    const previews = input.relaxationOptions
      .flatMap((option) => option.recommendations)
      .slice(0, 3)
      .map((listing) => `${listing.id}（${listing.area}，S$${listing.monthlyRentSgd.toLocaleString()}/月）`)
      .join("；");
    return chinese
      ? `当前条件之间存在取舍。可考虑：${options || "告诉我哪个条件最灵活"}。${previews ? `调整后可以先看：${previews}。` : ""}`
      : `The current requirements involve a trade-off. Consider: ${options || "tell me which condition is most flexible"}.${previews ? ` Homes unlocked by these changes include: ${previews}.` : ""}`;
  }

  if (input.mode === "sensitive") {
    return chinese
      ? "我理解你希望住得自在、和室友相处合拍。我不能按国籍、种族或其他受保护特征筛选或排序房源，但可以继续按语言沟通、安静时段、做饭、吸烟、访客、宠物、预算、地点和明确的合租规则来帮你找。"
      : "I understand that feeling comfortable and compatible at home matters. I cannot filter or rank homes by nationality, race, or another protected trait, but I can help with neutral criteria such as communication needs, quiet hours, cooking, smoking, visitors, pets, budget, location, and explicit house rules.";
  }

  if (input.mode === "reset") {
    return chinese
      ? "已清空之前的租房条件。请告诉我新的预算和想租单间还是整套房。"
      : "I’ve cleared the previous requirements. What is your new budget, and do you need a room or a whole unit?";
  }

  return chinese
    ? "我可以解释这个问题，但涉及合同或市场惯例的内容，请在签约前向发布者或专业人士确认。"
    : "I can explain this at a product-guidance level, but contractual or market details should be confirmed before signing.";
}

export class RentalAgentOrchestrator {
  constructor(
    private readonly provider: AgentModelProvider,
    private readonly listings: NormalizedListing[],
  ) {}

  private async prepareTurn(
    requestInput: ChatRequest,
    emit?: StreamEmitter,
    signal?: AbortSignal,
  ): Promise<PreparedTurn> {
    const request = chatRequestSchema.parse(requestInput);
    emit?.({
      type: "status",
      phase: "analyzing",
      label: "Understanding your brief…",
    });
    throwIfAborted(signal);

    const currentState = request.state ?? createInitialConversationState();
    const analysis = await this.provider.analyzeTurn({
      message: request.message,
      history: request.history,
      state: currentState,
      signal,
    });
    throwIfAborted(signal);
    emit?.({
      type: "status",
      phase: "matching",
      label: "Checking the supplied listings…",
    });
    const responseLanguage = detectResponseLanguage(
      request.message,
      analysis.language,
    );

    const merged = analysis.intent === "reset"
      ? resetState(currentState)
      : mergeConversationState(currentState, analysis.patch);

    let mode = modeForIntent(analysis.intent);
    let effectiveIntent = analysis.intent;
    let state = merged.state;
    const stateChanges = [...merged.changes];
    let recommendations: ListingRecommendation[] = [];
    let tradeoffRecommendations: ListingRecommendation[] = [];
    let relaxationOptions: RelaxationOption[] = [];
    let clarificationQuestion = analysis.clarifyingQuestion;
    const additionalGuidance = commuteGuidance(state);
    let selectedListingId: string | undefined;
    const bestEffortOpenHomeType = canRecommendWithOpenHomeType(
      request.message,
      state,
      analysis,
    );
    const homeTypeComparisonRequested = asksForHomeTypeComparison(request.message) &&
      hasSearchableBrief(state);

    if (bestEffortOpenHomeType) {
      mode = "recommendations";
      effectiveIntent = "search";
      clarificationQuestion = null;
      additionalGuidance.push(
        "The user explicitly authorized a best-effort recommendation. Do not ask for room versus whole unit again. Treat home type as open, search the supplied listings using the validated budget and location or destination, and explain that the recommendation keeps both home types open because the user delegated that choice.",
      );
    }

    if (
      !bestEffortOpenHomeType &&
      !homeTypeComparisonRequested &&
      analysis.needsClarification &&
      analysis.intent !== "sensitive_request"
    ) {
      mode = "clarification";
      clarificationQuestion ??=
        responseLanguage === "zh"
          ? "请补充你的预算，以及想租单间还是整套房。"
          : "What is your budget, and are you looking for a room or a whole unit?";
      additionalGuidance.push(
        "No listing search was executed for this turn. Ask only the clarification question and do not say that there are no matching listings.",
      );
    } else if (homeTypeComparisonRequested) {
      recommendations = recommendHomeTypeAlternatives(this.listings, state);
      if (recommendations.length > 0) {
        mode = "recommendations";
        effectiveIntent = "search";
        clarificationQuestion = null;
        additionalGuidance.push(
          "The user is comparing a whole unit with a master room. Search and present both home-type paths using the same validated budget, area, property and lifestyle constraints. Keep at least one supplied recommendation for each type when available, label the two paths clearly, and explain the concrete differences using only the listing evidence. Do not ask the room-versus-whole-unit question again.",
        );
      } else {
        additionalGuidance.push(
          "The user is comparing a whole unit with a master room, but no supplied listing passed both alternative filters. Explain the conceptual difference without inventing available homes.",
        );
      }
    } else if (analysis.intent === "search" || bestEffortOpenHomeType) {
      recommendations = recommendListings(this.listings, state);
      if (!recommendations.length) {
        mode = "tradeoff";
        relaxationOptions = diagnoseNoMatches(this.listings, state);
        tradeoffRecommendations = recommendationsFromRelaxations(relaxationOptions);
        additionalGuidance.push(...relaxationGuidance(relaxationOptions));
        additionalGuidance.push(
          "The relaxation previews are real supplied listings under the named one-condition change. Present them as alternatives, never as exact matches, and make the strongest practical option clear.",
        );
      } else {
        additionalGuidance.push(
          `There are ${recommendations.length} recommendations that pass the deterministic hard filters. Explain the strongest reasons, fit tier, data confidence, and material caveats without presenting heuristic commute evidence as verified.`,
        );
      }
    } else if (analysis.intent === "listing_followup") {
      const asksForClosestMrt = /mrt|nearest|closest|walk|地铁|最近|距离/u.test(request.message);
      const comparesCurrentShortlist = asksForClosestMrt && /these|new|options|which|哪个|哪些|新/u.test(request.message);
      const closestMrtRecommendation = asksForClosestMrt && comparesCurrentShortlist
        ? recommendationClosestToMrt(this.listings, state)
        : undefined;
      const referencedListingId =
        (comparesCurrentShortlist ? null : analysis.referencedListingId) ??
        closestMrtRecommendation?.id ??
        state.selectedListingId ??
        state.lastRecommendedListingIds[0];

      const recommendation = referencedListingId
        ? recommendationForListing(this.listings, referencedListingId, state)
        : undefined;
      if (recommendation) {
        recommendations = [recommendation];
        selectedListingId = recommendation.id;
      }
      additionalGuidance.push(
        recommendation
          ? "Answer only about the single supplied listing. Negotiability and any absent field are unknown."
          : "No listing could be resolved from the validated state. Ask the user for a listing ID or an unambiguous position.",
      );
      if (recommendation) {
        additionalGuidance.push(...listingQuestionGuidance(request.message, state));
        if (comparesCurrentShortlist) {
          const shortlistByWalk = state.lastRecommendedListingIds
            .map((id) => recommendationForListing(this.listings, id, state))
            .filter((listing): listing is ListingRecommendation => Boolean(listing))
            .sort((left, right) =>
              (left.nearestMrt?.walkMinutes ?? Number.POSITIVE_INFINITY) -
                (right.nearestMrt?.walkMinutes ?? Number.POSITIVE_INFINITY),
            );
          additionalGuidance.push(
            `The latest shortlist was compared by supplied MRT station walk minutes: ${shortlistByWalk.map((listing) => `${listing.id}=${listing.nearestMrt?.walkMinutes ?? "unknown"} minutes`).join(", ")}. ${recommendation.id} is the closest by this one criterion. Do not call it the best overall home: its match score (${recommendation.matchScore}/100) still measures fit against the broader brief, not MRT distance.`,
          );
        }
      }
    } else if (analysis.intent === "concept_explanation") {
      additionalGuidance.push(
        ...conceptGuidance(request.message, this.listings),
      );
    } else if (analysis.intent === "tradeoff") {
      relaxationOptions = diagnoseNoMatches(this.listings, state);
      tradeoffRecommendations = recommendationsFromRelaxations(relaxationOptions);
      additionalGuidance.push(...relaxationGuidance(relaxationOptions));
      additionalGuidance.push(
        "Show the user at least one concrete supplied home for each useful relaxation when previews exist. Explain the compromise, then give a practical recommendation and let the user choose which adjustment to apply.",
      );
    } else if (analysis.intent === "sensitive_request") {
      additionalGuidance.push(
        ...sensitiveRequestGuidance(analysis.sensitiveCategory),
      );
    } else if (analysis.intent === "reset") {
      clarificationQuestion =
        responseLanguage === "zh"
          ? "请告诉我新的预算，以及想租单间还是整套房。"
          : "What is your new budget, and do you need a room or a whole unit?";
      additionalGuidance.push(
        "Confirm that previous constraints were cleared, then ask one concise restart question.",
      );
    }

    const displayedRecommendations = recommendations.length
      ? recommendations
      : tradeoffRecommendations;
    if (!selectedListingId && mode === "tradeoff") {
      selectedListingId = displayedRecommendations[0]?.id;
    }
    const remembered = rememberEvidence(
      state,
      displayedRecommendations,
      selectedListingId,
      mode === "recommendations" || mode === "tradeoff",
      stateChanges,
    );
    state = remembered.state;
    stateChanges.push(...remembered.changes);

    return {
      request,
      analysis,
      effectiveIntent,
      responseLanguage,
      mode,
      state,
      stateChanges,
      recommendations,
      tradeoffRecommendations,
      relaxationOptions,
      clarificationQuestion,
      additionalGuidance,
    };
  }

  private composeInput(prepared: PreparedTurn) {
    return {
      userMessage: prepared.request.message,
      language: prepared.responseLanguage,
      intent: prepared.effectiveIntent,
      state: prepared.state,
      stateChanges: prepared.stateChanges,
      listings: prepared.recommendations.length
        ? prepared.recommendations
        : prepared.tradeoffRecommendations,
      clarificationQuestion: prepared.clarificationQuestion,
      additionalGuidance: prepared.additionalGuidance,
    };
  }

  private result(
    prepared: PreparedTurn,
    assistantMessage: string,
    degraded: boolean,
  ): AgentTurnResult {
    return {
      requestId: crypto.randomUUID(),
      mode: prepared.mode,
      assistantMessage,
      state: prepared.state,
      stateChanges: prepared.stateChanges,
      recommendations: prepared.recommendations,
      tradeoffRecommendations: prepared.tradeoffRecommendations,
      relaxationOptions: prepared.relaxationOptions,
      analysis: {
        intent: prepared.analysis.intent,
        confidence: prepared.analysis.confidence,
      },
      degraded,
    };
  }

  async run(requestInput: ChatRequest): Promise<AgentTurnResult> {
    const prepared = await this.prepareTurn(requestInput);

    let assistantMessage: string;
    let degraded = false;

    try {
      const response = await this.provider.composeGroundedResponse(
        this.composeInput(prepared),
      );
      assistantMessage = response.message;
    } catch {
      degraded = true;
      assistantMessage = fallbackMessage({
        mode: prepared.mode,
        language: prepared.responseLanguage,
        clarificationQuestion: prepared.clarificationQuestion,
        recommendations: prepared.recommendations,
        relaxationOptions: prepared.relaxationOptions,
      });
    }

    return this.result(prepared, assistantMessage, degraded);
  }

  async runStreaming(
    requestInput: ChatRequest,
    emit: StreamEmitter,
    signal?: AbortSignal,
  ): Promise<AgentTurnResult> {
    const prepared = await this.prepareTurn(requestInput, emit, signal);
    emit({
      type: "status",
      phase: "composing",
      label: "Writing an evidence-backed answer…",
    });

    let assistantMessage = "";
    let degraded = false;
    let streamedText = "";

    try {
      if (this.provider.composeGroundedResponseStream) {
        const response = await this.provider.composeGroundedResponseStream(
          this.composeInput(prepared),
          (delta) => {
            streamedText += delta;
            emit({ type: "delta", delta });
          },
          signal,
        );
        assistantMessage = response.message;
      } else {
        const response = await this.provider.composeGroundedResponse(
          this.composeInput(prepared),
        );
        assistantMessage = response.message;
        emit({ type: "delta", delta: assistantMessage });
      }
    } catch (error) {
      if (signal?.aborted || streamedText) throw error;
      degraded = true;
      assistantMessage = fallbackMessage({
        mode: prepared.mode,
        language: prepared.responseLanguage,
        clarificationQuestion: prepared.clarificationQuestion,
        recommendations: prepared.recommendations,
        relaxationOptions: prepared.relaxationOptions,
      });
      emit({ type: "delta", delta: assistantMessage });
    }

    return this.result(prepared, assistantMessage, degraded);
  }
}

function throwIfAborted(signal?: AbortSignal) {
  if (!signal?.aborted) return;
  const error = new Error("The request was aborted.");
  error.name = "AbortError";
  throw error;
}
