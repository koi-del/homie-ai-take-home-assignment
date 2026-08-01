import { z } from "zod";
import { AgentProviderError } from "@/server/agent/provider/errors";

const llmEnvironmentSchema = z
  .object({
    LLM_BASE_URL: z
      .url()
      .refine((value) => new URL(value).protocol === "https:", "必须使用 HTTPS"),
    LLM_API_KEY: z.string().trim().min(1),
    LLM_MODEL: z.string().trim().min(1).max(200),
    LLM_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(20_000),
    LLM_MAX_RETRIES: z.coerce.number().int().min(0).max(4).default(2),
  })
  .strict();

export type LlmConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
};

function removeTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, "");
}

export function getLlmConfig(
  environment: Record<string, string | undefined> = process.env,
): LlmConfig {
  const result = llmEnvironmentSchema.safeParse({
    LLM_BASE_URL: environment.LLM_BASE_URL,
    LLM_API_KEY: environment.LLM_API_KEY,
    LLM_MODEL: environment.LLM_MODEL,
    LLM_TIMEOUT_MS: environment.LLM_TIMEOUT_MS,
    LLM_MAX_RETRIES: environment.LLM_MAX_RETRIES,
  });

  if (!result.success) {
    const missingOrInvalid = result.error.issues.map((issue) => String(issue.path[0])).join(", ");
    throw new AgentProviderError(
      "LLM_NOT_CONFIGURED",
      "模型服务配置缺失或无效：" + missingOrInvalid,
      { retryable: false },
    );
  }

  return {
    baseUrl: removeTrailingSlashes(result.data.LLM_BASE_URL),
    apiKey: result.data.LLM_API_KEY,
    model: result.data.LLM_MODEL,
    timeoutMs: result.data.LLM_TIMEOUT_MS,
    maxRetries: result.data.LLM_MAX_RETRIES,
  };
}
