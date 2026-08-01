import "server-only";

import { getLlmConfig } from "@/server/config/env";
import { OpenAICompatibleProvider } from "./openai-compatible";
import type { AgentModelProvider } from "./types";

export function createAgentModelProvider(): AgentModelProvider {
  return new OpenAICompatibleProvider(getLlmConfig());
}

export type {
  AgentModelProvider,
  AgentResponse,
  AnalyzeTurnInput,
  ComposeResponseInput,
} from "./types";
export { AgentProviderError, toPublicProviderError } from "./errors";
