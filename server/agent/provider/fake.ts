import type { TurnAnalysis } from "@/lib/agent/contracts";
import type {
  AgentModelProvider,
  AgentResponse,
  AnalyzeTurnInput,
  ComposeResponseInput,
} from "./types";

type FakeProviderOptions = {
  analyzeTurn?:
    | TurnAnalysis
    | ((input: AnalyzeTurnInput) => TurnAnalysis | Promise<TurnAnalysis>);
  composeResponse?:
    | AgentResponse
    | ((input: ComposeResponseInput) => AgentResponse | Promise<AgentResponse>);
};

const defaultAnalysis: TurnAnalysis = {
  intent: "clarify",
  patch: {
    set: {},
    clear: [],
    collections: {},
  },
  referencedListingId: null,
  needsClarification: true,
  missingCriticalFields: ["maxRent", "listingType"],
  clarifyingQuestion: "What is your budget, and are you looking for a room or a whole unit?",
  sensitiveCategory: null,
  language: "en",
  confidence: 1,
};

export class FakeAgentModelProvider implements AgentModelProvider {
  readonly analyzeCalls: AnalyzeTurnInput[] = [];
  readonly composeCalls: ComposeResponseInput[] = [];

  constructor(private readonly options: FakeProviderOptions = {}) {}

  async analyzeTurn(input: AnalyzeTurnInput): Promise<TurnAnalysis> {
    this.analyzeCalls.push(structuredClone(input));
    const result = this.options.analyzeTurn ?? defaultAnalysis;
    return typeof result === "function" ? result(input) : structuredClone(result);
  }

  async composeGroundedResponse(
    input: ComposeResponseInput,
  ): Promise<AgentResponse> {
    this.composeCalls.push(structuredClone(input));
    const result = this.options.composeResponse ?? {
      message: input.clarificationQuestion ?? "I’m ready to help with your rental search.",
    };
    return typeof result === "function" ? result(input) : structuredClone(result);
  }
}
