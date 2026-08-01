import { describe, expect, it } from "vitest";
import { AgentProviderError } from "@/server/agent/provider/errors";
import { getLlmConfig } from "./env";

describe("LLM environment configuration", () => {
  it("parses required settings and applies safe defaults", () => {
    const config = getLlmConfig({
      LLM_BASE_URL: "https://example.com/compatible-mode/v1/",
      LLM_API_KEY: "test-secret",
      LLM_MODEL: "test-model",
    });

    expect(config).toEqual({
      baseUrl: "https://example.com/compatible-mode/v1",
      apiKey: "test-secret",
      model: "test-model",
      timeoutMs: 20_000,
      maxRetries: 2,
    });
  });

  it("rejects insecure or incomplete configuration without exposing values", () => {
    const secret = "must-never-appear";

    expect.assertions(4);
    try {
      getLlmConfig({
        LLM_BASE_URL: "http://example.com/v1",
        LLM_API_KEY: secret,
        LLM_MODEL: "",
      });
    } catch (error) {
      expect(error).toBeInstanceOf(AgentProviderError);
      expect((error as AgentProviderError).code).toBe("LLM_NOT_CONFIGURED");
      expect((error as Error).message).not.toContain(secret);
      expect((error as Error).message).toContain("LLM_BASE_URL");
    }
  });

  it("validates timeout and retry bounds", () => {
    expect(() =>
      getLlmConfig({
        LLM_BASE_URL: "https://example.com/v1",
        LLM_API_KEY: "test-secret",
        LLM_MODEL: "test-model",
        LLM_TIMEOUT_MS: "100",
        LLM_MAX_RETRIES: "9",
      }),
    ).toThrow(AgentProviderError);
  });
});
