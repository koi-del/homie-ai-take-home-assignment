import { turnAnalysisSchema } from "@/lib/agent/schemas";
import type { ChatMessage, TurnAnalysis } from "@/lib/agent/contracts";
import type { LlmConfig } from "@/server/config/env";
import { ANALYZE_TURN_SYSTEM_PROMPT } from "@/server/agent/prompts/analyze-turn";
import { COMPOSE_RESPONSE_SYSTEM_PROMPT } from "@/server/agent/prompts/compose-response";
import { AgentProviderError } from "./errors";
import {
  ANALYZE_TURN_TOOL_NAME,
  analyzeTurnTool,
} from "./tool-schema";
import { getModelCapabilities } from "./model-capabilities";
import type {
  AgentModelProvider,
  AgentResponse,
  AnalyzeTurnInput,
  ComposeResponseInput,
  FetchLike,
  ProviderDependencies,
} from "./types";

type ProviderMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type ChatCompletionRequest = {
  model: string;
  messages: ProviderMessage[];
  tools?: readonly unknown[];
  tool_choice?: "auto" | "none" | {
    type: "function";
    function: { name: string };
  };
  enable_thinking?: boolean;
  stream: boolean;
};

type ChatCompletionResponse = {
  id?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: Array<{
        function?: {
          name?: string;
          arguments?: string;
        };
      }>;
    };
  }>;
};

type ChatCompletionStreamChunk = {
  choices?: Array<{
    delta?: {
      content?: string | null;
    };
  }>;
};

const defaultSleep = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

function historyMessages(history: ChatMessage[]): ProviderMessage[] {
  return history.map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new AgentProviderError(
      "LLM_BAD_RESPONSE",
      "模型返回了无法解析的结构化数据。",
      { retryable: false, cause: error },
    );
  }
}

function validationSummary(analysis: unknown): string {
  const result = turnAnalysisSchema.safeParse(analysis);
  if (result.success) return "";
  return result.error.issues
    .slice(0, 6)
    .map((issue) => issue.path.join(".") + ": " + issue.message)
    .join("; ");
}

const modelFieldAliases: Record<string, string> = {
  budget: "maxRent",
  area: "areas",
  neighbourhood: "areas",
  neighborhoods: "areas",
  neighbourhoods: "areas",
  propertyType: "propertyTypes",
  mustHaves: "mustHave",
  niceToHaves: "niceToHave",
};

function normalizeAnalysisCandidate(candidate: unknown): unknown {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return candidate;
  }

  const source = candidate as Record<string, unknown>;
  const normalizedSource = { ...source };
  // Some Qwen snapshots emit "" for nullable fields despite the JSON schema
  // allowing null. Normalize that provider quirk before Zod validation.
  for (const field of ["referencedListingId", "clarifyingQuestion", "sensitiveCategory"]) {
    if (normalizedSource[field] === "") normalizedSource[field] = null;
  }
  if (!source.patch || typeof source.patch !== "object" || Array.isArray(source.patch)) {
    return normalizedSource;
  }

  const patch = source.patch as Record<string, unknown>;
  const rawClear = Array.isArray(patch.clear) ? patch.clear : [];
  const collections = patch.collections && typeof patch.collections === "object" && !Array.isArray(patch.collections)
    ? { ...(patch.collections as Record<string, unknown>) }
    : {};
  const clear: string[] = [];

  for (const value of rawClear) {
    if (typeof value !== "string") {
      clear.push(String(value));
      continue;
    }
    const normalized = modelFieldAliases[value] ?? value;
    if (["areas", "propertyTypes", "mustHave", "niceToHave"].includes(normalized)) {
      collections[normalized] = { mode: "replace", values: [] };
    } else {
      clear.push(normalized);
    }
  }

  return {
    ...normalizedSource,
    patch: {
      ...patch,
      clear,
      collections,
    },
  };
}

function extractAnalysis(response: ChatCompletionResponse): TurnAnalysis {
  const message = response.choices?.[0]?.message;
  const toolCall = message?.tool_calls?.find(
    (candidate) => candidate.function?.name === ANALYZE_TURN_TOOL_NAME,
  );

  const rawArguments = toolCall?.function?.arguments;
  const candidate =
    typeof rawArguments === "string"
      ? parseJson(rawArguments)
      : typeof message?.content === "string"
        ? parseJson(message.content)
        : null;

  const normalizedCandidate = normalizeAnalysisCandidate(candidate);
  const result = turnAnalysisSchema.safeParse(normalizedCandidate);
  if (!result.success) {
    throw new AgentProviderError(
      "LLM_BAD_RESPONSE",
      "模型结构化输出未通过校验：" + validationSummary(normalizedCandidate),
      { retryable: false },
    );
  }

  return result.data;
}

function extractText(response: ChatCompletionResponse): string {
  const content = response.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new AgentProviderError(
      "LLM_BAD_RESPONSE",
      "模型没有返回可用的回复内容。",
      { retryable: false },
    );
  }
  return content;
}

async function readChatCompletionStream(
  response: Response,
  onText: (delta: string) => void,
): Promise<AgentResponse> {
  if (!response.body) {
    throw new AgentProviderError(
      "LLM_BAD_RESPONSE",
      "模型服务没有返回可读取的流式内容。",
      { retryable: true },
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let message = "";
  let finished = false;

  function consumeLine(line: string) {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.startsWith("data:")) return;

    const data = trimmed.slice("data:".length).trim();
    if (data === "[DONE]") {
      finished = true;
      return;
    }

    let chunk: ChatCompletionStreamChunk;
    try {
      chunk = JSON.parse(data) as ChatCompletionStreamChunk;
    } catch (error) {
      throw new AgentProviderError(
        "LLM_BAD_RESPONSE",
        "模型服务返回了无法解析的流式内容。",
        { retryable: false, cause: error },
      );
    }

    const delta = chunk.choices?.[0]?.delta?.content;
    if (typeof delta === "string" && delta) {
      message += delta;
      onText(delta);
    }
  }

  while (!finished) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    lines.forEach(consumeLine);
    if (done) break;
  }

  if (buffer) consumeLine(buffer);

  if (!message.trim()) {
    throw new AgentProviderError(
      "LLM_BAD_RESPONSE",
      "模型没有返回可用的回复内容。",
      { retryable: false },
    );
  }

  return { message: message.trim() };
}

function mapHttpError(status: number): AgentProviderError {
  if (status === 401 || status === 403) {
    return new AgentProviderError(
      "LLM_AUTH_FAILED",
      "模型服务认证失败，请检查 API Key 和工作空间权限。",
      { status, retryable: false },
    );
  }

  if (status === 404) {
    return new AgentProviderError(
      "LLM_MODEL_NOT_FOUND",
      "模型或兼容接口地址不存在，请检查模型名称和 Base URL。",
      { status, retryable: false },
    );
  }

  if (status === 408) {
    return new AgentProviderError(
      "LLM_TIMEOUT",
      "模型服务请求超时，请稍后重试。",
      { status, retryable: true },
    );
  }

  if (status === 429) {
    return new AgentProviderError(
      "LLM_RATE_LIMITED",
      "模型服务请求过于频繁，请稍后重试。",
      { status, retryable: true },
    );
  }

  if (status >= 500) {
    return new AgentProviderError(
      "LLM_UNAVAILABLE",
      "模型服务暂时不可用，请稍后重试。",
      { status, retryable: true },
    );
  }

  return new AgentProviderError(
    "LLM_BAD_REQUEST",
    "模型服务拒绝了请求，请检查模型能力和请求参数。",
    { status, retryable: false },
  );
}

export class OpenAICompatibleProvider implements AgentModelProvider {
  private readonly fetcher: FetchLike;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly random: () => number;

  constructor(
    private readonly config: LlmConfig,
    dependencies: ProviderDependencies = {},
  ) {
    this.fetcher = dependencies.fetcher ?? globalThis.fetch.bind(globalThis);
    this.sleep = dependencies.sleep ?? defaultSleep;
    this.random = dependencies.random ?? Math.random;
  }

  async analyzeTurn(input: AnalyzeTurnInput): Promise<TurnAnalysis> {
    const baseMessages: ProviderMessage[] = [
      { role: "system", content: ANALYZE_TURN_SYSTEM_PROMPT },
      {
        role: "system",
        content: "Current validated conversation state:\n" + JSON.stringify(input.state),
      },
      ...historyMessages(input.history),
      { role: "user", content: input.message },
    ];

    let lastFormatError: AgentProviderError | undefined;
    const capabilities = getModelCapabilities(this.config.model);

    for (let formatAttempt = 0; formatAttempt < 2; formatAttempt += 1) {
      const messages =
        formatAttempt === 0
          ? baseMessages
          : [
              ...baseMessages,
              {
                role: "system" as const,
                content:
                  "The previous analyze_rental_turn result was invalid. Call the tool again and return every required field using the exact schema.",
              },
            ];

      const response = await this.createChatCompletion({
        model: this.config.model,
        messages,
        tools: [analyzeTurnTool],
        tool_choice: capabilities.analysisToolChoice === "auto"
          ? "auto"
          : {
              type: "function",
              function: { name: ANALYZE_TURN_TOOL_NAME },
            },
        enable_thinking: capabilities.thinking,
        stream: false,
      }, input.signal);

      try {
        return extractAnalysis(response);
      } catch (error) {
        if (!(error instanceof AgentProviderError)) throw error;
        lastFormatError = error;
      }
    }

    throw (
      lastFormatError ??
      new AgentProviderError(
        "LLM_BAD_RESPONSE",
        "模型未能返回有效的结构化分析。",
        { retryable: false },
      )
    );
  }

  async composeGroundedResponse(
    input: ComposeResponseInput,
  ): Promise<AgentResponse> {
    const verifiedContext = {
      userMessage: input.userMessage,
      language: input.language,
      intent: input.intent,
      state: input.state,
      stateChanges: input.stateChanges,
      listings: input.listings,
      clarificationQuestion: input.clarificationQuestion ?? null,
      additionalGuidance: input.additionalGuidance ?? [],
    };

    const response = await this.createChatCompletion({
      model: this.config.model,
      messages: [
        { role: "system", content: COMPOSE_RESPONSE_SYSTEM_PROMPT },
        {
          role: "user",
          content:
            "Use only this verified application context to answer:\n" +
            JSON.stringify(verifiedContext),
        },
      ],
      enable_thinking: getModelCapabilities(this.config.model).thinking,
      stream: false,
    }, input.signal);

    return { message: extractText(response) };
  }

  async composeGroundedResponseStream(
    input: ComposeResponseInput,
    onText: (delta: string) => void,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    const verifiedContext = {
      userMessage: input.userMessage,
      language: input.language,
      intent: input.intent,
      state: input.state,
      stateChanges: input.stateChanges,
      listings: input.listings,
      clarificationQuestion: input.clarificationQuestion ?? null,
      additionalGuidance: input.additionalGuidance ?? [],
    };

    return this.createStreamingChatCompletion(
      {
        model: this.config.model,
        messages: [
          { role: "system", content: COMPOSE_RESPONSE_SYSTEM_PROMPT },
          {
            role: "user",
            content:
              "Use only this verified application context to answer:\n" +
              JSON.stringify(verifiedContext),
          },
        ],
        enable_thinking: getModelCapabilities(this.config.model).thinking,
        stream: true,
      },
      onText,
      signal ?? input.signal,
    );
  }

  private async createChatCompletion(
    body: ChatCompletionRequest,
    signal?: AbortSignal,
  ): Promise<ChatCompletionResponse> {
    let lastError: AgentProviderError | undefined;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt += 1) {
      try {
        const response = await this.performRequest(body, signal);
        try {
          return (await response.json()) as ChatCompletionResponse;
        } catch (error) {
          throw new AgentProviderError(
            "LLM_BAD_RESPONSE",
            "模型服务返回了无法解析的响应。",
            { retryable: true, cause: error },
          );
        }
      } catch (error) {
        const providerError =
          error instanceof AgentProviderError
            ? error
            : new AgentProviderError(
                "LLM_UNAVAILABLE",
                "无法连接模型服务，请稍后重试。",
                { retryable: true, cause: error },
              );

        lastError = providerError;
        if (signal?.aborted || !providerError.retryable || attempt >= this.config.maxRetries) {
          throw providerError;
        }

        const backoff = 400 * 2 ** attempt + Math.floor(this.random() * 100);
        await this.sleep(backoff);
      }
    }

    throw (
      lastError ??
      new AgentProviderError(
        "LLM_UNAVAILABLE",
        "模型服务暂时不可用。",
        { retryable: true },
      )
    );
  }

  private async createStreamingChatCompletion(
    body: ChatCompletionRequest,
    onText: (delta: string) => void,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    let lastError: AgentProviderError | undefined;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt += 1) {
      let emitted = false;
      try {
        const response = await this.performRequest(body, signal);
        return await readChatCompletionStream(response, (delta) => {
          emitted = true;
          onText(delta);
        });
      } catch (error) {
        const providerError =
          error instanceof AgentProviderError
            ? error
            : new AgentProviderError(
                "LLM_UNAVAILABLE",
                "无法连接模型服务，请稍后重试。",
                { retryable: true, cause: error },
              );

        lastError = providerError;
        if (
          signal?.aborted ||
          emitted ||
          !providerError.retryable ||
          attempt >= this.config.maxRetries
        ) {
          throw providerError;
        }

        const backoff = 400 * 2 ** attempt + Math.floor(this.random() * 100);
        await this.sleep(backoff);
      }
    }

    throw (
      lastError ??
      new AgentProviderError(
        "LLM_UNAVAILABLE",
        "模型服务暂时不可用。",
        { retryable: true },
      )
    );
  }

  private async performRequest(
    body: ChatCompletionRequest,
    signal?: AbortSignal,
  ): Promise<Response> {
    const controller = new AbortController();
    const abortExternalRequest = () => controller.abort();
    if (signal?.aborted) {
      controller.abort();
    } else {
      signal?.addEventListener("abort", abortExternalRequest, { once: true });
    }
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const response = await this.fetcher(
        this.config.baseUrl + "/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + this.config.apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        },
      );

      if (!response.ok) throw mapHttpError(response.status);
      return response;
    } catch (error) {
      if (
        (error instanceof DOMException && error.name === "AbortError") ||
        (error instanceof Error && error.name === "AbortError")
      ) {
        throw new AgentProviderError(
          "LLM_TIMEOUT",
          "模型服务请求超时，请稍后重试。",
          { retryable: true, cause: error },
        );
      }
      throw error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abortExternalRequest);
    }
  }
}
