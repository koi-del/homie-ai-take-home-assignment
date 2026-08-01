import rawListings from "@/data/listings.json";
import { normalizeListings } from "@/lib/listings/normalize";
import type { RawListing } from "@/lib/listings/types";
import { getLlmConfig } from "@/server/config/env";
import { RentalAgentOrchestrator } from "@/server/agent/orchestrator";
import {
  AgentProviderError,
  toPublicProviderError,
} from "@/server/agent/provider/errors";
import { OpenAICompatibleProvider } from "@/server/agent/provider/openai-compatible";

async function main() {
  const config = getLlmConfig();
  const provider = new OpenAICompatibleProvider(config);
  const listings = normalizeListings(rawListings as RawListing[]);
  const agent = new RentalAgentOrchestrator(provider, listings);

  const result = await agent.run({
    message:
      "I need a common room in Tampines under S$1,200. Cooking must be allowed.",
    history: [],
  });

  const semanticallyValid =
    result.analysis.intent === "search" &&
    result.state.maxRent === 1_200 &&
    result.state.roomType === "common_room" &&
    result.state.areas.some((area) => area.toLowerCase() === "tampines") &&
    result.state.cookingRequired === true &&
    result.recommendations.length > 0 &&
    result.recommendations.every(
      (listing) =>
        listing.monthlyRentSgd <= 1_200 &&
        listing.roomType === "common_room" &&
        listing.area.toLowerCase() === "tampines" &&
        listing.cookingAllowed,
    );

  if (!semanticallyValid) {
    throw new AgentProviderError(
      "LLM_BAD_RESPONSE",
      "Agent 调用成功，但端到端结果未通过业务语义检查。",
      { retryable: false },
    );
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        model: config.model,
        mode: result.mode,
        state: {
          maxRent: result.state.maxRent,
          areas: result.state.areas,
          roomType: result.state.roomType,
          cookingRequired: result.state.cookingRequired,
        },
        recommendationIds: result.recommendations.map(
          (listing) => listing.id,
        ),
        degraded: result.degraded,
        replyPreview: result.assistantMessage.slice(0, 300),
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
