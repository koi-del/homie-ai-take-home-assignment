import type {
  AgentTurnMode,
  ConversationState,
  ListingRecommendation,
  RelaxationOption,
  StateChange,
} from "@/lib/agent/contracts";
import type { WorkspaceMessage, WorkspaceSession, WorkspaceSnapshot, WorkspaceUser } from "@/lib/workspace/types";

export type ChatUiMessage = WorkspaceMessage & {
  streaming?: boolean;
};

export type { WorkspaceSession, WorkspaceSnapshot, WorkspaceUser };

export type ChatApiResult = {
  requestId: string;
  mode: AgentTurnMode;
  assistantMessage: string;
  state: ConversationState;
  stateChanges: StateChange[];
  recommendations: ListingRecommendation[];
  tradeoffRecommendations: ListingRecommendation[];
  relaxationOptions: RelaxationOption[];
  analysis: {
    intent: string;
    confidence: number;
  };
  degraded: boolean;
};

export type ChatApiError = {
  error?: {
    code?: string;
    message?: string;
    retryable?: boolean;
  };
};

export type ChatStreamEvent =
  | {
      type: "status";
      phase: "analyzing" | "matching" | "composing";
      label: string;
    }
  | {
      type: "delta";
      delta: string;
    }
  | {
      type: "complete";
      result: ChatApiResult;
    }
  | {
      type: "error";
      error: {
        code: string;
        message: string;
        retryable: boolean;
      };
    };
