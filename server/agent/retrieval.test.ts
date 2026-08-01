import { describe, expect, it } from "vitest";
import { createInitialConversationState } from "@/lib/agent/state";
import type { RawListing } from "@/lib/listings/types";
import { normalizeListings } from "@/lib/listings/normalize";
import { diagnoseNoMatches, recommendListings } from "./retrieval";

function rawListing(overrides: Partial<RawListing> = {}): RawListing {
  return {
    id: "TEST001",
    title: "Test room",
    propertyType: "HDB",
    listingType: "room",
    roomType: "common_room",
    hdbFlatType: null,
    bedrooms: 1,
    bathrooms: 1,
    sizeSqft: 150,
    district: "D18",
    area: "Tampines",
    address: "1 Test Street",
    nearestMrt: { station: "Tampines", line: "EWL", walkMinutes: 8 },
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
      occupantType: "any",
      maxOccupants: 1,
      gender: null,
      nationality: null,
    },
    directOwner: true,
    agentFee: "none",
    imageCount: 3,
    coordinates: { lat: 1.35, lng: 103.94 },
    postedDate: "2026-06-01",
    description: "Synthetic test listing",
    ...overrides,
  };
}

describe("recommendation ranking policy", () => {
  it("keeps the ranked shortlist diverse without dropping alternatives", () => {
    const listings = normalizeListings([
      rawListing({ id: "TAMPINES001", monthlyRentSgd: 650 }),
      rawListing({ id: "TAMPINES002", monthlyRentSgd: 700 }),
      rawListing({ id: "BEDOK001", area: "Bedok", monthlyRentSgd: 800 }),
      rawListing({ id: "TAMPINES003", monthlyRentSgd: 850 }),
    ]);
    const state = {
      ...createInitialConversationState(),
      maxRent: 1_000,
      listingType: "room" as const,
    };

    const results = recommendListings(listings, state, 4);

    expect(results).toHaveLength(4);
    expect(results.slice(0, 3).map((listing) => listing.id)).toEqual([
      "TAMPINES001",
      "TAMPINES002",
      "BEDOK001",
    ]);
  });

  it("reports the cost and incremental choices for a relaxation", () => {
    const listings = normalizeListings([
      rawListing({ id: "OVER001", monthlyRentSgd: 900 }),
      rawListing({ id: "OVER002", monthlyRentSgd: 1_000 }),
    ]);
    const state = {
      ...createInitialConversationState(),
      maxRent: 800,
      listingType: "room" as const,
      roomType: "common_room" as const,
    };

    const options = diagnoseNoMatches(listings, state);
    const budget = options.find((option) => option.field === "maxRent");

    expect(budget).toMatchObject({
      availableCount: 1,
      addedCount: 1,
      cost: "medium",
    });
    expect(budget?.explanation).toContain("monthly cost");
  });
});
