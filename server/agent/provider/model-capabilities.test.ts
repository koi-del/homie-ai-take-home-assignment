import { describe, expect, it } from "vitest";
import { getModelCapabilities } from "./model-capabilities";

describe("model capability resolution", () => {
  it.each([
    "qwen3.7-max-2026-05-17",
    "qwen3.7-max-2026-06-08",
    "qwen3.7-max-2027-01-15",
    "Qwen3.7-Max-2027-01-15",
    "qwen3_7-max-next",
  ])("recognizes %s as a Qwen 3.7 Max snapshot", (model) => {
    expect(getModelCapabilities(model)).toEqual({
      thinking: true,
      analysisToolChoice: "auto",
    });
  });

  it("keeps the default OpenAI-compatible contract for other models", () => {
    expect(getModelCapabilities("qwen3.5-plus-2026-01-01")).toEqual({
      thinking: false,
      analysisToolChoice: "required",
    });
    expect(getModelCapabilities("gpt-compatible-model")).toEqual({
      thinking: false,
      analysisToolChoice: "required",
    });
  });
});
