/**
 * Provider-specific request capabilities.
 *
 * The model name is the only runtime switch exposed to the app.  Keep model
 * quirks here instead of spreading date-version checks through the provider.
 * This lets a new snapshot of the same model family inherit the known-safe
 * request contract automatically.
 */
export type ModelCapabilities = {
  /** Whether the provider requires its thinking mode for this model family. */
  thinking: boolean;
  /** Function calling mode accepted while thinking is enabled. */
  analysisToolChoice: "auto" | "required";
};

const defaultCapabilities: ModelCapabilities = {
  thinking: false,
  analysisToolChoice: "required",
};

const qwenThinkingCapabilities: ModelCapabilities = {
  thinking: true,
  analysisToolChoice: "auto",
};

function normalizeModelId(model: string): string {
  return model.trim().toLowerCase().replace(/[\s_]+/gu, "-");
}

/**
 * Resolve capabilities by family, not by a dated snapshot.
 *
 * Qwen 3.7 Max snapshots reject `enable_thinking: false` and reject a forced
 * function object while thinking is enabled.  The date suffix is deliberately
 * not part of this matcher so future snapshots work after an env-only switch.
 */
export function getModelCapabilities(model: string): ModelCapabilities {
  const normalized = normalizeModelId(model);

  if (/^qwen3[.-]7-max(?:-|$)/u.test(normalized)) {
    return qwenThinkingCapabilities;
  }

  return defaultCapabilities;
}
