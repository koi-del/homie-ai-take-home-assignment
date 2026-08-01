import type { AgentTurnResult } from "./contracts";

export type AgentStreamPhase = "analyzing" | "matching" | "composing";

export type AgentStreamEvent =
  | {
      type: "status";
      phase: AgentStreamPhase;
      label: string;
    }
  | {
      type: "delta";
      delta: string;
    }
  | {
      type: "complete";
      result: AgentTurnResult;
    }
  | {
      type: "error";
      error: {
        code: string;
        message: string;
        retryable: boolean;
      };
    };
