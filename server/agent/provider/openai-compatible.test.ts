import { describe, expect, it, vi } from "vitest";
import { createInitialConversationState } from "@/lib/agent/state";
import type { TurnAnalysis } from "@/lib/agent/contracts";
import type { LlmConfig } from "@/server/config/env";
import { AgentProviderError } from "./errors";
import { OpenAICompatibleProvider } from "./openai-compatible";
import type { FetchLike } from "./types";

const config: LlmConfig = {
  baseUrl: "https://example.com/compatible-mode/v1",
  apiKey: "private-test-key",
  model: "test-model",
  timeoutMs: 1_000,
  maxRetries: 0,
};

const validAnalysis: TurnAnalysis = {
  intent: "search",
  patch: {
    set: {
      maxRent: 1_200,
      listingType: "room",
    },
    clear: [],
    collections: {
      areas: {
        mode: "replace",
        values: ["Tampines"],
      },
    },
  },
  referencedListingId: null,
  needsClarification: false,
  missingCriticalFields: [],
  clarifyingQuestion: null,
  sensitiveCategory: null,
  language: "en",
  confidence: 0.98,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function toolCallResponse(analysis: unknown): Response {
  return jsonResponse({
    id: "test-response",
    choices: [
      {
        message: {
          role: "assistant",
          content: "",
          tool_calls: [
            {
              id: "call-1",
              type: "function",
              function: {
                name: "analyze_rental_turn",
                arguments: JSON.stringify(analysis),
              },
            },
          ],
        },
      },
    ],
  });
}

const analyzeInput = {
  message: "Find me a room in Tampines under $1,200.",
  history: [],
  state: createInitialConversationState(),
};

describe("OpenAI-compatible provider", () => {
  it("forces the analysis tool and validates its arguments", async () => {
    const fetcher = vi.fn<FetchLike>().mockResolvedValue(toolCallResponse(validAnalysis));
    const provider = new OpenAICompatibleProvider(config, { fetcher });

    const result = await provider.analyzeTurn(analyzeInput);

    expect(result).toEqual(validAnalysis);
    expect(fetcher).toHaveBeenCalledTimes(1);

    const [url, request] = fetcher.mock.calls[0];
    const body = JSON.parse(String(request?.body));
    expect(url).toBe("https://example.com/compatible-mode/v1/chat/completions");
    expect(new Headers(request?.headers).get("Authorization")).toBe(
      "Bearer private-test-key",
    );
    expect(body.tool_choice.function.name).toBe("analyze_rental_turn");
    expect(body.enable_thinking).toBe(false);
    expect(body.stream).toBe(false);
  });

  it("uses Qwen thinking-compatible automatic tool calling for future snapshots", async () => {
    const fetcher = vi.fn<FetchLike>().mockResolvedValue(toolCallResponse(validAnalysis));
    const provider = new OpenAICompatibleProvider(
      { ...config, model: "Qwen3.7-Max-2027-01-15" },
      { fetcher },
    );

    await expect(provider.analyzeTurn(analyzeInput)).resolves.toEqual(validAnalysis);

    const body = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(body.tool_choice).toBe("auto");
    expect(body.enable_thinking).toBe(true);
  });

  it("normalizes empty strings emitted for nullable analysis fields", async () => {
    const fetcher = vi.fn<FetchLike>().mockResolvedValue(toolCallResponse({
      ...validAnalysis,
      referencedListingId: "",
      clarifyingQuestion: "",
      sensitiveCategory: "",
    }));
    const provider = new OpenAICompatibleProvider(config, { fetcher });

    await expect(provider.analyzeTurn(analyzeInput)).resolves.toMatchObject({
      referencedListingId: null,
      clarifyingQuestion: null,
      sensitiveCategory: null,
    });
  });

  it("normalizes common model aliases when clearing a collection", async () => {
    const fetcher = vi.fn<FetchLike>().mockResolvedValue(toolCallResponse({
      ...validAnalysis,
      patch: {
        set: {},
        clear: ["neighbourhoods"],
        collections: {},
      },
    }));
    const provider = new OpenAICompatibleProvider(config, { fetcher });

    await expect(provider.analyzeTurn(analyzeInput)).resolves.toMatchObject({
      patch: {
        clear: [],
        collections: {
          areas: { mode: "replace", values: [] },
        },
      },
    });
  });

  it("retries a rate limit response and then succeeds", async () => {
    const fetcher = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(jsonResponse({ error: "rate limited" }, 429))
      .mockResolvedValueOnce(toolCallResponse(validAnalysis));
    const sleep = vi.fn(async () => undefined);
    const provider = new OpenAICompatibleProvider(
      { ...config, maxRetries: 1 },
      { fetcher, sleep, random: () => 0 },
    );

    await expect(provider.analyzeTurn(analyzeInput)).resolves.toEqual(validAnalysis);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(400);
  });

  it("does not retry authentication failures or expose the API key", async () => {
    const fetcher = vi
      .fn<FetchLike>()
      .mockResolvedValue(jsonResponse({ error: "unauthorized" }, 401));
    const provider = new OpenAICompatibleProvider(
      { ...config, maxRetries: 2 },
      { fetcher },
    );

    await expect(provider.analyzeTurn(analyzeInput)).rejects.toMatchObject({
      code: "LLM_AUTH_FAILED",
      retryable: false,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);

    try {
      await provider.analyzeTurn(analyzeInput);
    } catch (error) {
      expect((error as Error).message).not.toContain(config.apiKey);
    }
  });

  it("makes one correction attempt for invalid structured output", async () => {
    const fetcher = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(toolCallResponse({ intent: "search" }))
      .mockResolvedValueOnce(toolCallResponse(validAnalysis));
    const provider = new OpenAICompatibleProvider(config, { fetcher });

    await expect(provider.analyzeTurn(analyzeInput)).resolves.toEqual(validAnalysis);
    expect(fetcher).toHaveBeenCalledTimes(2);

    const secondRequest = JSON.parse(String(fetcher.mock.calls[1][1]?.body));
    expect(secondRequest.messages.at(-1).content).toContain(
      "previous analyze_rental_turn result was invalid",
    );
  });

  it("returns a stable timeout error", async () => {
    const fetcher: FetchLike = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    const provider = new OpenAICompatibleProvider(
      { ...config, timeoutMs: 5 },
      { fetcher },
    );

    await expect(provider.analyzeTurn(analyzeInput)).rejects.toMatchObject({
      code: "LLM_TIMEOUT",
      retryable: true,
    });
  });

  it("composes a grounded text response", async () => {
    const fetcher = vi.fn<FetchLike>().mockResolvedValue(
      jsonResponse({
        choices: [
          {
            message: {
              role: "assistant",
              content: "I found one verified option.",
            },
          },
        ],
      }),
    );
    const provider = new OpenAICompatibleProvider(config, { fetcher });

    const response = await provider.composeGroundedResponse({
      userMessage: "Show me a room.",
      language: "en",
      intent: "search",
      state: createInitialConversationState(),
      stateChanges: [],
      listings: [],
    });

    expect(response).toEqual({ message: "I found one verified option." });
  });

  it("streams grounded text deltas and enables provider streaming", async () => {
    const fetcher = vi.fn<FetchLike>().mockResolvedValue(
      new Response(
        [
          'data: {"choices":[{"delta":{"content":"I found "}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"one verified option."}}]}\n\n',
          "data: [DONE]\n\n",
        ].join(""),
        {
          headers: { "Content-Type": "text/event-stream" },
        },
      ),
    );
    const provider = new OpenAICompatibleProvider(config, { fetcher });
    const deltas: string[] = [];

    const response = await provider.composeGroundedResponseStream(
      {
        userMessage: "Show me a room.",
        language: "en",
        intent: "search",
        state: createInitialConversationState(),
        stateChanges: [],
        listings: [],
      },
      (delta) => deltas.push(delta),
    );

    expect(response).toEqual({ message: "I found one verified option." });
    expect(deltas).toEqual(["I found ", "one verified option."]);
    const body = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(body.stream).toBe(true);
  });

  it("classifies malformed JSON responses", async () => {
    const fetcher = vi
      .fn<FetchLike>()
      .mockResolvedValue(
        new Response("not-json", {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    const provider = new OpenAICompatibleProvider(config, { fetcher });

    await expect(provider.composeGroundedResponse({
      userMessage: "Hello",
      language: "en",
      intent: "clarify",
      state: createInitialConversationState(),
      stateChanges: [],
      listings: [],
    })).rejects.toBeInstanceOf(AgentProviderError);
  });
});
