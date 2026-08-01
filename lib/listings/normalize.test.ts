import { describe, expect, it } from "vitest";
import { normalizeListing, normalizeListings, REFERENCE_DATE } from "./normalize";
import { RawListing } from "./types";

it("uses the assignment reference date", () => {
  expect(REFERENCE_DATE).toBe("2026-07-28");
});

function rawListing(overrides: Partial<RawListing> = {}): RawListing {
  return {
    id: "TEST001",
    title: "Test listing",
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
    monthlyRentSgd: 1000,
    deposit: { months: 1 },
    leaseMinMonths: 12,
    availableFrom: "2026-09-01",
    furnishing: "fully",
    utilitiesIncluded: true,
    cookingAllowed: false,
    aircon: true,
    amenities: [],
    petFriendly: false,
    tenantPreferences: {
      occupantType: "any",
      maxOccupants: 1,
      gender: "any",
      nationality: null,
    },
    directOwner: false,
    agentFee: "half_month",
    imageCount: 3,
    coordinates: { lat: 1.35, lng: 103.94 },
    postedDate: "2026-06-01",
    description: "Test listing",
    ...overrides,
  };
}

describe("listing normalization", () => {
  it("parses dirty values and records data quality flags", () => {
    const listing = normalizeListing(rawListing({
      monthlyRentSgd: "$3500 negotiable",
      deposit: "1 month",
      area: "  tampines  ",
      availableFrom: "ASAP",
      nearestMrt: null,
      district: "",
      sizeSqft: null,
    }));

    expect(listing.monthlyRentSgd).toBe(3500);
    expect(listing.rentStatus).toBe("valid");
    expect(listing.depositMonths).toBe(1);
    expect(listing.areaKey).toBe("tampines");
    expect(listing.availabilityKind).toBe("immediate");
    expect(listing.qualityFlags).toEqual(expect.arrayContaining([
      "immediate-availability",
      "missing-nearest-mrt",
      "missing-district",
      "missing-size",
    ]));
  });

  it("deduplicates by id and marks the retained record", () => {
    const listings = normalizeListings([
      rawListing({ id: "DUP001" }),
      rawListing({ id: "DUP001", title: "Duplicate copy" }),
    ]);

    expect(listings).toHaveLength(1);
    expect(listings[0].qualityFlags).toContain("duplicate-id");
    expect(listings[0].title).toBe("Test listing");
  });

  it("marks zero and implausible rents as non-searchable", () => {
    expect(normalizeListing(rawListing({ monthlyRentSgd: 0 })).rentStatus).toBe("invalid");
    expect(normalizeListing(rawListing({ monthlyRentSgd: 62500 })).rentStatus).toBe("suspicious");
  });
});
