import { describe, expect, it } from "vitest";
import type { TurnAnalysis } from "@/lib/agent/contracts";
import { createInitialConversationState } from "@/lib/agent/state";
import { normalizeListings } from "@/lib/listings/normalize";
import type { RawListing } from "@/lib/listings/types";
import { FakeAgentModelProvider } from "./provider/fake";
import { RentalAgentOrchestrator } from "./orchestrator";

function rawListing(overrides: Partial<RawListing> = {}): RawListing {
  return {
    id: "SG-TEST-1",
    title: "Tampines common room",
    propertyType: "HDB",
    listingType: "room",
    roomType: "common_room",
    hdbFlatType: null,
    bedrooms: 1,
    bathrooms: 1,
    sizeSqft: 130,
    district: "D18",
    area: "Tampines",
    address: "1 Synthetic Street",
    nearestMrt: {
      station: "Tampines",
      line: "EWL",
      walkMinutes: 7,
    },
    monthlyRentSgd: 900,
    deposit: { months: 1 },
    leaseMinMonths: 6,
    availableFrom: "2026-09-01",
    furnishing: "fully",
    utilitiesIncluded: true,
    cookingAllowed: true,
    aircon: true,
    amenities: [],
    petFriendly: false,
    tenantPreferences: {
      occupantType: "professional",
      maxOccupants: 1,
      gender: "female",
      nationality: "Chinese",
    },
    directOwner: true,
    agentFee: "none",
    imageCount: 4,
    coordinates: { lat: 1.35, lng: 103.94 },
    postedDate: "2026-07-20",
    description: "Synthetic test listing",
    ...overrides,
  };
}

function analysis(
  overrides: Partial<TurnAnalysis> = {},
): TurnAnalysis {
  return {
    intent: "search",
    patch: {
      set: {},
      clear: [],
      collections: {},
    },
    referencedListingId: null,
    needsClarification: false,
    missingCriticalFields: [],
    clarifyingQuestion: null,
    sensitiveCategory: null,
    language: "en",
    confidence: 0.98,
    ...overrides,
  };
}

const listings = normalizeListings([
  rawListing(),
  rawListing({
    id: "SG-TEST-2",
    title: "Bedok master room",
    area: "Bedok",
    roomType: "master_room",
    monthlyRentSgd: 1_300,
    utilitiesIncluded: false,
  }),
  rawListing({
    id: "SG-TEST-3",
    title: "Jurong East HDB whole unit",
    area: "Jurong East",
    listingType: "whole_unit",
    roomType: null,
    bedrooms: 2,
    monthlyRentSgd: 2_400,
    tenantPreferences: {
      occupantType: "family",
      maxOccupants: 2,
      gender: null,
      nationality: null,
    },
  }),
]);

describe("RentalAgentOrchestrator", () => {
  it("turns validated state changes into grounded recommendations", async () => {
    const provider = new FakeAgentModelProvider({
      analyzeTurn: analysis({
        patch: {
          set: { maxRent: 1_000, roomType: "common_room" },
          clear: [],
          collections: {
            areas: { mode: "replace", values: ["Tampines"] },
          },
        },
      }),
      composeResponse: { message: "I found one verified option." },
    });
    const agent = new RentalAgentOrchestrator(provider, listings);

    const result = await agent.run({
      message: "Common room in Tampines below $1,000",
      history: [],
    });

    expect(result.mode).toBe("recommendations");
    expect(result.recommendations.map((listing) => listing.id)).toEqual([
      "SG-TEST-1",
    ]);
    expect(result.state.lastRecommendedListingIds).toEqual(["SG-TEST-1"]);
    expect(result.recommendations[0]).not.toHaveProperty("tenantPreferences");
    expect(provider.composeCalls[0].listings[0].monthlyRentSgd).toBe(900);
  });

  it("recommends when the user delegates the open home-type choice", async () => {
    const provider = new FakeAgentModelProvider({
      analyzeTurn: analysis({
        intent: "clarify",
        needsClarification: true,
        missingCriticalFields: ["listingType"],
        clarifyingQuestion: "Are you looking for a room or a whole unit?",
      }),
      composeResponse: ({ intent, listings: recommendations }) => ({
        message: `${intent}: ${recommendations.length} recommendations`,
      }),
    });
    const agent = new RentalAgentOrchestrator(provider, listings);
    const state = {
      ...createInitialConversationState(),
      maxRent: 1_500,
      destination: "Raffles Place",
    };

    const result = await agent.run({
      message: "just show me whatever you think is best",
      history: [],
      state,
    });

    expect(result.mode).toBe("recommendations");
    expect(result.recommendations).toHaveLength(2);
    expect(result.state.lastRecommendedListingIds).toHaveLength(2);
    expect(provider.composeCalls[0].intent).toBe("search");
    expect(provider.composeCalls[0].clarificationQuestion).toBeNull();
    expect(provider.composeCalls[0].additionalGuidance?.join(" ")).toContain(
      "best-effort recommendation",
    );
  });

  it("shows whole-unit and master-room options for a concrete home-type comparison", async () => {
    const provider = new FakeAgentModelProvider({
      analyzeTurn: analysis({ intent: "concept_explanation" }),
      composeResponse: { message: "Here are both home-type paths to compare." },
    });
    const agent = new RentalAgentOrchestrator(provider, listings);
    const state = {
      ...createInitialConversationState(),
      maxRent: 2_500,
      destination: "Jurong East",
      propertyTypes: ["HDB"],
      occupants: 2,
      listingType: "whole_unit" as const,
    };

    const result = await agent.run({
      message: "Is a whole flat better than just renting a master room for two people?",
      history: [],
      state,
    });

    expect(result.mode).toBe("recommendations");
    expect(result.recommendations.map((listing) => listing.listingType)).toEqual([
      "whole_unit",
      "room",
    ]);
    expect(result.recommendations[1].roomType).toBe("master_room");
    expect(result.recommendations[1].comparisonOnly).toBe(true);
    expect(provider.composeCalls[0].intent).toBe("search");
    expect(provider.composeCalls[0].additionalGuidance?.join(" ")).toContain(
      "comparing a whole unit with a master room",
    );
  });

  it("diagnoses a no-match result one constraint at a time", async () => {
    const provider = new FakeAgentModelProvider({
      analyzeTurn: analysis({
        patch: {
          set: { maxRent: 800, roomType: "common_room" },
          clear: [],
          collections: {
            areas: { mode: "replace", values: ["Tampines"] },
          },
        },
      }),
      composeResponse: { message: "There is a budget trade-off." },
    });
    const agent = new RentalAgentOrchestrator(provider, listings);

    const result = await agent.run({
      message: "I cannot spend more than $800.",
      history: [],
    });

    expect(result.mode).toBe("tradeoff");
    expect(result.recommendations).toEqual([]);
    expect(result.tradeoffRecommendations).toHaveLength(1);
    expect(result.relaxationOptions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "maxRent",
          availableCount: 1,
        }),
      ]),
    );
  });

  it("resolves an unambiguous follow-up to the previous top listing", async () => {
    const provider = new FakeAgentModelProvider({
      analyzeTurn: analysis({
        intent: "listing_followup",
      }),
      composeResponse: { message: "Utilities are included." },
    });
    const agent = new RentalAgentOrchestrator(provider, listings);
    const state = {
      ...createInitialConversationState(),
      lastRecommendedListingIds: ["SG-TEST-1", "SG-TEST-2"],
    };

    const result = await agent.run({
      message: "Are utilities included in the top pick?",
      history: [],
      state,
    });

    expect(result.mode).toBe("listing_followup");
    expect(result.state.selectedListingId).toBe("SG-TEST-1");
    expect(result.recommendations).toHaveLength(1);
    expect(result.recommendations[0].utilitiesIncluded).toBe(true);
  });

  it("answers closest-MRT questions from the latest shortlist", async () => {
    const provider = new FakeAgentModelProvider({
      analyzeTurn: analysis({ intent: "listing_followup" }),
      composeResponse: { message: "The current shortlist is led by the closest station." },
    });
    const agent = new RentalAgentOrchestrator(provider, listings);
    const state = {
      ...createInitialConversationState(),
      maxRent: 1_500,
      lastRecommendedListingIds: ["SG-TEST-2", "SG-TEST-1"],
      selectedListingId: "SG-TEST-2",
    };

    const result = await agent.run({
      message: "Of these new ones, which is closest to an MRT?",
      history: [],
      state,
    });

    expect(result.mode).toBe("listing_followup");
    expect(result.recommendations).toHaveLength(1);
    expect(result.recommendations[0].id).toBe("SG-TEST-1");
    expect(result.state.selectedListingId).toBe("SG-TEST-1");
  });

  it("never exposes sensitive listing preferences to a sensitive request", async () => {
    const provider = new FakeAgentModelProvider({
      analyzeTurn: analysis({
        intent: "sensitive_request",
        sensitiveCategory: "nationality",
      }),
      composeResponse: { message: "I can help with neutral criteria." },
    });
    const agent = new RentalAgentOrchestrator(provider, listings);

    const result = await agent.run({
      message: "Only show rooms for one nationality.",
      history: [],
    });

    expect(result.mode).toBe("sensitive");
    expect(result.recommendations).toEqual([]);
    expect(provider.composeCalls[0].listings).toEqual([]);
    expect(provider.composeCalls[0].additionalGuidance?.join(" ")).toContain(
      "do not filter",
    );
  });

  it("preserves state and returns a deterministic fallback if composing fails", async () => {
    const provider = new FakeAgentModelProvider({
      analyzeTurn: analysis({
        patch: {
          set: { maxRent: 1_000 },
          clear: [],
          collections: {},
        },
      }),
      composeResponse: () => {
        throw new Error("provider unavailable");
      },
    });
    const agent = new RentalAgentOrchestrator(provider, listings);

    const result = await agent.run({
      message: "My budget is $1,000.",
      history: [],
    });

    expect(result.degraded).toBe(true);
    expect(result.state.maxRent).toBe(1_000);
    expect(result.recommendations[0].id).toBe("SG-TEST-1");
    expect(result.assistantMessage).toContain("SG-TEST-1");
  });

  it("asks a focused question instead of dumping listings on a vague start", async () => {
    const provider = new FakeAgentModelProvider({
      analyzeTurn: analysis({
        intent: "clarify",
        needsClarification: true,
        missingCriticalFields: ["maxRent", "listingType"],
        clarifyingQuestion: "What is your budget, and room or whole unit?",
        language: "zh",
      }),
      composeResponse: { message: "What is your budget, and room or whole unit?" },
    });
    const agent = new RentalAgentOrchestrator(provider, listings);

    const result = await agent.run({
      message: "Help me find a place.",
      history: [],
    });

    expect(result.mode).toBe("clarification");
    expect(result.recommendations).toEqual([]);
    expect(provider.composeCalls[0].language).toBe("en");
    expect(provider.composeCalls[0].additionalGuidance?.join(" ")).toContain(
      "No listing search was executed",
    );
  });

  it("emits progress and text events for a streaming turn", async () => {
    const provider = new FakeAgentModelProvider({
      analyzeTurn: analysis({
        intent: "clarify",
        needsClarification: true,
        clarifyingQuestion: "What is your budget?",
      }),
      composeResponse: { message: "What is your budget?" },
    });
    const agent = new RentalAgentOrchestrator(provider, listings);
    const events: Array<{ type: string; label?: string; delta?: string }> = [];

    const result = await agent.runStreaming(
      { message: "Help me find a place.", history: [] },
      (event) => events.push(event),
    );

    expect(events.map((event) => event.type)).toEqual([
      "status",
      "status",
      "status",
      "delta",
    ]);
    expect(events[0].label).toContain("Understanding");
    expect(events.at(-1)?.delta).toBe("What is your budget?");
    expect(result.assistantMessage).toBe("What is your budget?");
  });
});
