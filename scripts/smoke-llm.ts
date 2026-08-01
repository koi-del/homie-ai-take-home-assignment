import { createInitialConversationState } from "@/lib/agent/state";
import { getLlmConfig } from "@/server/config/env";
import {
  AgentProviderError,
  toPublicProviderError,
} from "@/server/agent/provider/errors";
import { OpenAICompatibleProvider } from "@/server/agent/provider/openai-compatible";

async function main() {
  const config = getLlmConfig();
  const provider = new OpenAICompatibleProvider(config);

  const analysis = await provider.analyzeTurn({
    message: "I need a common room in Tampines under S$1,200.",
    history: [],
    state: createInitialConversationState(),
  });

  const tampinesIsArea = analysis.patch.collections.areas?.values.some(
    (area) => area.toLowerCase() === "tampines",
  );
  const semanticallyValid =
    analysis.intent === "search" &&
    analysis.patch.set.maxRent === 1_200 &&
    analysis.patch.set.roomType === "common_room" &&
    analysis.patch.set.destination === undefined &&
    tampinesIsArea;

  if (!semanticallyValid) {
    throw new AgentProviderError(
      "LLM_BAD_RESPONSE",
      "模型调用成功，但意图抽取结果未通过业务语义冒烟检查。",
      { retryable: false },
    );
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        model: config.model,
        intent: analysis.intent,
        patch: analysis.patch,
        confidence: analysis.confidence,
      },
      null,
      2,
    ),
  );
}

main().catch((error: unknown) => {
  const publicError = toPublicProviderError(error);
  console.error(
    JSON.stringify(
      {
        ok: false,
        ...publicError,
      },
      null,
      2,
    ),
  );

  process.exitCode = error instanceof AgentProviderError ? 2 : 1;
});
