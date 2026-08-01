import type {
  AgentTurnResult,
  ChatMessage,
  ChatRequest,
  ConversationState,
} from "@/lib/agent/contracts";
import type { NormalizedListing } from "@/lib/listings/types";
import { stateToSearchCriteria } from "./retrieval";
import type { AgentModelProvider } from "./provider/types";
import { searchListings } from "@/lib/listings/search";

export type ConversationTurn = {
  turn: number;
  role: "user";
  content: string;
};

export type ConversationScenario = {
  sessionId: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  persona: string;
  situation: string;
  turns: ConversationTurn[];
};

export type ReplayTraceTurn = {
  turn: ConversationTurn;
  result: AgentTurnResult;
};

export type ReplayTrace = {
  scenario: ConversationScenario;
  turns: ReplayTraceTurn[];
};

export type ReplayIssue = {
  sessionId: string;
  turn?: number;
  code: string;
  message: string;
};

function sameIds(left: string[], right: string[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

export async function replayScenario(
  agent: { run(request: ChatRequest): Promise<AgentTurnResult> },
  scenario: ConversationScenario,
): Promise<ReplayTrace> {
  let state: ConversationState | undefined;
  const history: ChatMessage[] = [];
  const turns: ReplayTraceTurn[] = [];

  for (const turn of scenario.turns) {
    const result = await agent.run({
      message: turn.content,
      history: history.slice(-12),
      state,
    });

    turns.push({ turn, result });
    state = result.state;
    history.push(
      {
        id: `${scenario.sessionId}-user-${turn.turn}`,
        role: "user",
        content: turn.content,
      },
      {
        id: result.requestId,
        role: "assistant",
        content: result.assistantMessage,
      },
    );
  }

  return { scenario, turns };
}

export async function replayScenarios(
  agentFactory: (scenario: ConversationScenario) => {
    run(request: ChatRequest): Promise<AgentTurnResult>;
  },
  scenarios: ConversationScenario[],
): Promise<ReplayTrace[]> {
  const traces: ReplayTrace[] = [];

  for (const scenario of scenarios) {
    traces.push(await replayScenario(agentFactory(scenario), scenario));
  }

  return traces;
}

function validateRecommendationEvidence(
  result: AgentTurnResult,
  listings: NormalizedListing[],
  issueContext: Pick<ReplayIssue, "sessionId" | "turn">,
): ReplayIssue[] {
  const issues: ReplayIssue[] = [];
  const ids = result.recommendations.map((listing) => listing.id);

  if (new Set(ids).size !== ids.length) {
    issues.push({
      ...issueContext,
      code: "duplicate-recommendation",
      message: "推荐结果包含重复房源编号。",
    });
  }

  for (const recommendation of result.recommendations) {
    if ("tenantPreferences" in recommendation) {
      issues.push({
        ...issueContext,
        code: "sensitive-field-leak",
        message: `${recommendation.id} 暴露了 tenantPreferences。`,
      });
    }

    if (result.mode === "listing_followup") continue;

    const listing = listings.find((candidate) => candidate.id === recommendation.id);
    if (!listing) {
      issues.push({
        ...issueContext,
        code: "unknown-recommendation",
        message: `${recommendation.id} 不存在于标准化房源目录。`,
      });
      continue;
    }

    if (recommendation.comparisonOnly) continue;

    const matchingResults = searchListings(
      [listing],
      stateToSearchCriteria(result.state),
    );
    if (!matchingResults.length) {
      issues.push({
        ...issueContext,
        code: "hard-constraint-violation",
        message: `${recommendation.id} 不满足当前 state 的硬条件。`,
      });
    }
  }

  if (
    result.mode === "recommendations" &&
    !sameIds(result.state.lastRecommendedListingIds, ids)
  ) {
    issues.push({
      ...issueContext,
      code: "evidence-state-mismatch",
      message: "lastRecommendedListingIds 与当前推荐结果不一致。",
    });
  }

  if (
    (result.mode === "clarification" || result.mode === "sensitive") &&
    result.recommendations.length > 0
  ) {
    issues.push({
      ...issueContext,
      code: "unexpected-listings",
      message: `${result.mode} 轮次不应返回房源推荐。`,
    });
  }

  return issues;
}

export function validateReplayTrace(
  trace: ReplayTrace,
  listings: NormalizedListing[],
): ReplayIssue[] {
  const issues: ReplayIssue[] = [];

  for (const traceTurn of trace.turns) {
    issues.push(
      ...validateRecommendationEvidence(traceTurn.result, listings, {
        sessionId: trace.scenario.sessionId,
        turn: traceTurn.turn.turn,
      }),
    );
  }

  return issues;
}

export function formatReplayIssues(issues: ReplayIssue[]): string {
  if (!issues.length) return "No replay semantic issues found.";

  return issues
    .map((issue) => {
      const turnLabel = issue.turn === undefined ? "" : ` turn ${issue.turn}`;
      return `[${issue.code}] ${issue.sessionId}${turnLabel}: ${issue.message}`;
    })
    .join("\n");
}

export function summarizeTrace(trace: ReplayTrace) {
  return {
    sessionId: trace.scenario.sessionId,
    title: trace.scenario.title,
    difficulty: trace.scenario.difficulty,
    turns: trace.turns.length,
    modes: trace.turns.map(({ result }) => result.mode),
    recommendationTurns: trace.turns.filter(
      ({ result }) => result.recommendations.length > 0 || result.tradeoffRecommendations.length > 0,
    ).length,
    tradeoffPreviewTurns: trace.turns.filter(
      ({ result }) => result.tradeoffRecommendations.length > 0,
    ).length,
    degradedTurns: trace.turns.filter(({ result }) => result.degraded).length,
  };
}
