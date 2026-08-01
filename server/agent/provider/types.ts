import type {
  ChatMessage,
  ConversationState,
  ListingRecommendation,
  StateChange,
  TurnAnalysis,
} from "@/lib/agent/contracts";

export type AnalyzeTurnInput = {
  message: string;
  history: ChatMessage[];
  state: ConversationState;
  signal?: AbortSignal;
};

export type ComposeResponseInput = {
  userMessage: string;
  language: "en" | "zh" | "mixed";
  intent: TurnAnalysis["intent"];
  state: ConversationState;
  stateChanges: StateChange[];
  listings: ListingRecommendation[];
  clarificationQuestion?: string | null;
  additionalGuidance?: string[];
  signal?: AbortSignal;
};

export type AgentResponse = {
  message: string;
};

export type StreamText = (delta: string) => void;

export interface AgentModelProvider {
  analyzeTurn(input: AnalyzeTurnInput): Promise<TurnAnalysis>;
  composeGroundedResponse(input: ComposeResponseInput): Promise<AgentResponse>;
  composeGroundedResponseStream?: (
    input: ComposeResponseInput,
    onText: StreamText,
    signal?: AbortSignal,
  ) => Promise<AgentResponse>;
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type ProviderDependencies = {
  fetcher?: FetchLike;
  sleep?: (milliseconds: number) => Promise<void>;
  random?: () => number;
};
