import { describe, expect, it } from "vitest";
import { normalizeListings } from "./normalize";
import { searchListings } from "./search";
import { RawListing } from "./types";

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
    cookingAllowed: true,
    aircon: true,
    amenities: [],
    petFriendly: true,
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

describe("deterministic listing search", () => {
  it("applies hard filters and supports area aliases", () => {
    const listings = normalizeListings([
      rawListing({ id: "EAST001", monthlyRentSgd: 900 }),
      rawListing({ id: "WEST001", area: "Clementi", monthlyRentSgd: 800 }),
      rawListing({ id: "BAD001", monthlyRentSgd: 0 }),
    ]);

    const results = searchListings(listings, {
      maxRent: 1000,
      areas: ["east"],
      listingTypes: ["room"],
    });

    expect(results).toHaveLength(1);
    expect(results[0].listing.id).toBe("EAST001");
    expect(results[0].matchScore).toBeGreaterThan(0);
    expect(results[0].matchReasons.join(" ")).toContain("budget");
  });

  it("filters short-lease, cooking and availability requirements", () => {
    const listings = normalizeListings([
      rawListing({ id: "SHORT001", leaseMinMonths: 3, availableFrom: "Immediate" }),
      rawListing({ id: "LONG001", leaseMinMonths: 12, availableFrom: "2026-12-01" }),
    ]);

    const results = searchListings(listings, {
      maxLeaseMonths: 6,
      availableBefore: "2026-10-01",
      cookingRequired: true,
      petFriendlyRequired: true,
    });

    expect(results.map((result) => result.listing.id)).toEqual(["SHORT001"]);
  });

  it("enforces occupancy, floor-area and required-facility constraints", () => {
    const listings = normalizeListings([
      rawListing({
        id: "FAMILY001",
        listingType: "whole_unit",
        roomType: null,
        bedrooms: 3,
        sizeSqft: 1_000,
        amenities: ["Swimming Pool", "Gym"],
        tenantPreferences: {
          occupantType: "family",
          maxOccupants: 4,
          gender: null,
          nationality: null,
        },
      }),
      rawListing({
        id: "SMALL001",
        sizeSqft: 500,
        tenantPreferences: {
          occupantType: "any",
          maxOccupants: 2,
          gender: null,
          nationality: null,
        },
      }),
    ]);

    const results = searchListings(listings, {
      minOccupants: 4,
      minSizeSqft: 900,
      requiredAmenities: ["swimming pool", "gym"],
    });

    expect(results.map((result) => result.listing.id)).toEqual(["FAMILY001"]);
  });

  it("keeps residence area filtering and destination ranking together", () => {
    const listings = normalizeListings([
      rawListing({ id: "TAMPINES001", area: "Tampines", monthlyRentSgd: 900 }),
      rawListing({ id: "BEDOK001", area: "Bedok", monthlyRentSgd: 900 }),
    ]);

    const results = searchListings(listings, {
      areas: ["east"],
      preferredAreas: ["Bedok"],
      destination: "Bedok",
      commuteLimitMinutes: 30,
      listingTypes: ["room"],
    });

    expect(results.map((result) => result.listing.id)).toEqual([
      "BEDOK001",
      "TAMPINES001",
    ]);
    expect(results[0].evaluation.criteria).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "commute", status: "heuristic" }),
      ]),
    );
    expect(results[1].evaluation.criteria).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "commute", status: "unknown" }),
      ]),
    );
  });

  it("separates fit from data confidence and surfaces verification caveats", () => {
    const listings = normalizeListings([
      rawListing({
        id: "INCOMPLETE001",
        nearestMrt: null,
        sizeSqft: null,
        deposit: "unknown",
      }),
    ]);

    const result = searchListings(listings, { maxRent: 1_200 })[0];

    expect(result.matchScore).toBeGreaterThan(0);
    expect(result.evaluation.dataConfidence).toBeLessThan(100);
    expect(result.evaluation.fitTier).toBe("verify");
    expect(result.caveats.join(" ")).toContain("nearest MRT is missing");
    expect(result.caveats.join(" ")).toContain("deposit information is not provided");
  });

  it("treats an explicitly flexible budget as a bounded soft target", () => {
    const listings = normalizeListings([
      rawListing({ id: "TARGET001", monthlyRentSgd: 2_000 }),
      rawListing({ id: "FLEX001", monthlyRentSgd: 2_200 }),
      rawListing({ id: "TOO_HIGH001", monthlyRentSgd: 2_600 }),
    ]);

    const results = searchListings(listings, {
      maxRent: 2_000,
      budgetFlexible: true,
    });

    expect(results.map((result) => result.listing.id)).toEqual([
      "TARGET001",
      "FLEX001",
    ]);
    expect(results[0].evaluation.criteria).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "budget", status: "met" }),
      ]),
    );
    expect(results[1].evaluation.criteria).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "budget", status: "heuristic" }),
      ]),
    );
  });

  it("supports property aliases, exact lease terms, furnishing and aircon", () => {
    const listings = normalizeListings([
      rawListing({
        id: "CONDO001",
        propertyType: "Condominium",
        listingType: "whole_unit",
        roomType: null,
        leaseMinMonths: 12,
        furnishing: "fully",
        aircon: true,
      }),
      rawListing({
        id: "CONDO002",
        propertyType: "Condominium",
        listingType: "whole_unit",
        roomType: null,
        leaseMinMonths: 6,
        furnishing: "partial",
        aircon: false,
      }),
    ]);

    const results = searchListings(listings, {
      propertyTypes: ["condo"],
      listingTypes: ["whole_unit"],
      maxLeaseMonths: 12,
      leaseMode: "exact",
      furnishingRequired: "fully",
      airconRequired: true,
    });

    expect(results.map((result) => result.listing.id)).toEqual(["CONDO001"]);
    expect(results[0].evaluation.criteria).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "lease", status: "met" }),
        expect.objectContaining({ field: "furnishing", status: "met" }),
        expect.objectContaining({ field: "aircon", status: "met" }),
      ]),
    );
  });
});
