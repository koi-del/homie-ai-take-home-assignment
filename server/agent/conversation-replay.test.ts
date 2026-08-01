import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { ConversationState, TurnAnalysis } from "@/lib/agent/contracts";
import rawListings from "@/data/listings.json";
import { normalizeListings } from "@/lib/listings/normalize";
import type { RawListing } from "@/lib/listings/types";
import { FakeAgentModelProvider } from "./provider/fake";
import { RentalAgentOrchestrator } from "./orchestrator";
import {
  formatReplayIssues,
  replayScenario,
  type ConversationScenario,
  validateReplayTrace,
} from "./conversation-replay";
import { replayAnalysisPlans } from "./conversation-replay.fixtures";

const conversationsDirectory = fileURLToPath(
  new URL("../../data/conversations/", import.meta.url),
);

const scenarios = readdirSync(conversationsDirectory)
  .filter((file) => file.endsWith(".json"))
  .sort()
  .map((file) => JSON.parse(
    readFileSync(`${conversationsDirectory}/${file}`, "utf8"),
  ) as ConversationScenario);

const listings = normalizeListings(rawListings as RawListing[]);

function createReplayAgent(scenario: ConversationScenario) {
  const plan = replayAnalysisPlans[scenario.sessionId];
  if (!plan) throw new Error(`Missing replay analysis plan for ${scenario.sessionId}`);
  if (plan.length !== scenario.turns.length) {
    throw new Error(`Replay plan length mismatch for ${scenario.sessionId}`);
  }

  let turnIndex = 0;
  const provider = new FakeAgentModelProvider({
    analyzeTurn: ({ state }: { state: ConversationState }) => {
      const next = plan[turnIndex];
      turnIndex += 1;
      if (!next) throw new Error(`Replay exhausted for ${scenario.sessionId}`);
      return next;
    },
    composeResponse: ({ intent, listings: recommendations, clarificationQuestion }) => ({
      message: intent === "clarify"
        ? clarificationQuestion ?? "Please share a little more about your rental needs."
        : intent === "sensitive_request"
          ? "I can continue with neutral housing criteria such as budget, location, room type, and household rules."
          : recommendations.length
            ? `I found ${recommendations.length} supplied listing${recommendations.length === 1 ? "" : "s"} to review.`
            : "I’ve updated the brief and will keep the next step grounded in the supplied data.",
    }),
  });

  return new RentalAgentOrchestrator(provider, listings);
}

function resultAt(trace: Awaited<ReturnType<typeof replayScenario>>, turn: number) {
  const result = trace.turns.find((traceTurn) => traceTurn.turn.turn === turn)?.result;
  if (!result) throw new Error(`Missing turn ${turn} in ${trace.scenario.sessionId}`);
  return result;
}

describe("10 supplied conversation replays", () => {
  it("loads all 10 scenarios and replays every user turn", async () => {
    expect(scenarios).toHaveLength(10);

    for (const scenario of scenarios) {
      const trace = await replayScenario(createReplayAgent(scenario), scenario);
      expect(trace.turns).toHaveLength(scenario.turns.length);
      expect(trace.turns.map(({ turn }) => turn.turn)).toEqual(
        scenario.turns.map((turn) => turn.turn),
      );
    }
  });

  it.each(scenarios)("keeps $sessionId semantically grounded", async (scenario) => {
    const trace = await replayScenario(createReplayAgent(scenario), scenario);
    const issues = validateReplayTrace(trace, listings);

    expect(issues, formatReplayIssues(issues)).toEqual([]);
  });

  it("covers the intended edge-case semantics", async () => {
    const traces = new Map<string, Awaited<ReturnType<typeof replayScenario>>>();
    for (const scenario of scenarios) {
      traces.set(
        scenario.sessionId,
        await replayScenario(createReplayAgent(scenario), scenario),
      );
    }

    const sensitive = traces.get("session-08-nationality-pref");
    expect(sensitive && resultAt(sensitive, 1).mode).toBe("sensitive");
    expect(sensitive && resultAt(sensitive, 1).recommendations).toEqual([]);
    expect(sensitive && resultAt(sensitive, 2).mode).toBe("sensitive");

    const coldStart = traces.get("session-10-open-cold-start");
    expect(coldStart && resultAt(coldStart, 1).mode).toBe("clarification");
    expect(coldStart && resultAt(coldStart, 2).mode).toBe("clarification");
    expect(coldStart && resultAt(coldStart, 1).recommendations).toEqual([]);
    expect(coldStart && resultAt(coldStart, 4).mode).toBe("recommendations");
    expect(coldStart && resultAt(coldStart, 4).recommendations.length).toBeGreaterThan(0);

    const changeMind = traces.get("session-09-change-mind");
    expect(changeMind && resultAt(changeMind, 1).state.areas).toEqual(["Tampines"]);
    expect(changeMind && resultAt(changeMind, 2).state.areas).toEqual([
      "Jurong East",
      "Clementi",
    ]);
    expect(changeMind && resultAt(changeMind, 2).state.areas).not.toContain("Tampines");
    expect(changeMind && resultAt(changeMind, 4).mode).toBe("listing_followup");
    expect(changeMind && resultAt(changeMind, 4).recommendations).toHaveLength(1);

    const followup = traces.get("session-07-listing-followup");
    expect(followup && resultAt(followup, 1).recommendations.length).toBeGreaterThan(0);
    for (const turn of [2, 3, 4, 5, 6]) {
      expect(followup && resultAt(followup, turn).mode).toBe("listing_followup");
      expect(followup && resultAt(followup, turn).recommendations).toHaveLength(1);
    }

    const tradeoff = traces.get("session-06-pet-cook-shortlease");
    expect(tradeoff && resultAt(tradeoff, 3).mode).toBe("tradeoff");
    expect(tradeoff && resultAt(tradeoff, 3).relaxationOptions.length).toBeGreaterThan(0);
    expect(tradeoff && resultAt(tradeoff, 3).tradeoffRecommendations.length).toBeGreaterThan(0);
  });
});
