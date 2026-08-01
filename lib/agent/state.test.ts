import { describe, expect, it } from "vitest";
import { createInitialConversationState, mergeConversationState } from "./state";
import { statePatchSchema } from "./schemas";

describe("Agent conversation state", () => {
  it("creates a predictable initial state", () => {
    expect(createInitialConversationState()).toEqual({
      revision: 0,
      areas: [],
      propertyTypes: [],
      mustHave: [],
      niceToHave: [],
      lastRecommendedListingIds: [],
    });
  });

  it("sets scalar constraints and derives room listing type", () => {
    const result = mergeConversationState(createInitialConversationState(), {
      set: {
        maxRent: 1_000,
        roomType: "common_room",
      },
      clear: [],
      collections: {},
    });

    expect(result.state.maxRent).toBe(1_000);
    expect(result.state.roomType).toBe("common_room");
    expect(result.state.listingType).toBe("room");
    expect(result.state.revision).toBe(1);
  });

  it("preserves explicit budget, lease and furnishing semantics", () => {
    const result = mergeConversationState(createInitialConversationState(), {
      set: {
        maxRent: 2_000,
        budgetFlexible: true,
        leaseMonths: 12,
        leaseMode: "exact",
        furnishingRequired: "fully",
        airconRequired: true,
      },
      clear: [],
      collections: {},
    });

    expect(result.state).toMatchObject({
      maxRent: 2_000,
      budgetFlexible: true,
      leaseMonths: 12,
      leaseMode: "exact",
      furnishingRequired: "fully",
      airconRequired: true,
    });
  });

  it("replaces, appends and removes locations without duplicates", () => {
    const initial = {
      ...createInitialConversationState(),
      areas: ["Tampines"],
    };

    const replaced = mergeConversationState(initial, {
      set: {},
      clear: [],
      collections: {
        areas: { mode: "replace", values: ["Jurong East", "Clementi"] },
      },
    });
    expect(replaced.state.areas).toEqual(["Jurong East", "Clementi"]);

    const appended = mergeConversationState(replaced.state, {
      set: {},
      clear: [],
      collections: {
        areas: { mode: "append", values: ["clementi", "Buona Vista"] },
      },
    });
    expect(appended.state.areas).toEqual(["Jurong East", "Clementi", "Buona Vista"]);

    const removed = mergeConversationState(appended.state, {
      set: {},
      clear: [],
      collections: {
        areas: { mode: "remove", values: ["JURONG EAST"] },
      },
    });
    expect(removed.state.areas).toEqual(["Clementi", "Buona Vista"]);
  });

  it("clears obsolete constraints and invalidates stale recommendations", () => {
    const initial = {
      ...createInitialConversationState(),
      maxRent: 3_000,
      destination: "Raffles Place",
      lastRecommendedListingIds: ["SG0001", "SG0002"],
      selectedListingId: "SG0001",
    };

    const result = mergeConversationState(initial, {
      set: { maxRent: 3_500 },
      clear: ["destination"],
      collections: {},
    });

    expect(result.state.maxRent).toBe(3_500);
    expect(result.state.destination).toBeUndefined();
    expect(result.state.lastRecommendedListingIds).toEqual([]);
    expect(result.state.selectedListingId).toBeUndefined();
  });

  it("clears collection constraints through the same patch contract", () => {
    const current = {
      ...createInitialConversationState(),
      areas: ["NUS"],
      propertyTypes: ["HDB"],
      mustHave: ["aircon"],
    };

    const result = mergeConversationState(current, {
      set: {},
      clear: ["areas", "propertyTypes", "mustHave"],
      collections: {},
    });

    expect(result.state.areas).toEqual([]);
    expect(result.state.propertyTypes).toEqual([]);
    expect(result.state.mustHave).toEqual([]);
    expect(result.changes.map((change) => change.field)).toEqual([
      "areas",
      "propertyTypes",
      "mustHave",
    ]);
  });

  it("removes roomType when the user changes to a whole unit", () => {
    const initial = {
      ...createInitialConversationState(),
      listingType: "room" as const,
      roomType: "master_room" as const,
    };

    const result = mergeConversationState(initial, {
      set: { listingType: "whole_unit" },
      clear: [],
      collections: {},
    });

    expect(result.state.listingType).toBe("whole_unit");
    expect(result.state.roomType).toBeUndefined();
  });

  it("rejects sensitive or model-invented search fields", () => {
    expect(() =>
      statePatchSchema.parse({
        set: {
          nationality: "Chinese",
        },
      }),
    ).toThrow();
  });

  it("does not increment the revision for an empty patch", () => {
    const initial = createInitialConversationState();
    const result = mergeConversationState(initial, {
      set: {},
      clear: [],
      collections: {},
    });

    expect(result.state.revision).toBe(0);
    expect(result.changes).toEqual([]);
  });
});
