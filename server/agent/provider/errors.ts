export type AgentProviderErrorCode =
  | "LLM_NOT_CONFIGURED"
  | "LLM_AUTH_FAILED"
  | "LLM_RATE_LIMITED"
  | "LLM_TIMEOUT"
  | "LLM_BAD_REQUEST"
  | "LLM_BAD_RESPONSE"
  | "LLM_MODEL_NOT_FOUND"
  | "LLM_UNAVAILABLE";

type AgentProviderErrorOptions = {
  status?: number;
  retryable: boolean;
  cause?: unknown;
};

export class AgentProviderError extends Error {
  readonly code: AgentProviderErrorCode;
  readonly status?: number;
  readonly retryable: boolean;

  constructor(
    code: AgentProviderErrorCode,
    message: string,
    options: AgentProviderErrorOptions,
  ) {
    super(message, { cause: options.cause });
    this.name = "AgentProviderError";
    this.code = code;
    this.status = options.status;
    this.retryable = options.retryable;
  }
}

export function toPublicProviderError(error: unknown): {
  code: AgentProviderErrorCode;
  message: string;
  retryable: boolean;
} {
  if (error instanceof AgentProviderError) {
    return {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
    };
  }

  return {
    code: "LLM_UNAVAILABLE",
    message: "模型服务暂时不可用，请稍后重试。",
    retryable: true,
  };
}
