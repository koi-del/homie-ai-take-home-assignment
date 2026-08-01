import { createInitialConversationState } from "@/lib/agent/state";
import type { NormalizedListing, SearchCriteria } from "@/lib/listings/types";
import { searchListings } from "@/lib/listings/search";
import { recommendListings } from "./retrieval";

export type RankingEvaluationCase = {
  name: string;
  passed: boolean;
  details: string;
};

export type RankingEvaluationReport = {
  ok: boolean;
  caseCount: number;
  passedCount: number;
  cases: RankingEvaluationCase[];
};

function evaluateCase(
  name: string,
  results: ReturnType<typeof searchListings>,
  predicate: (results: ReturnType<typeof searchListings>) => boolean,
  details: string,
): RankingEvaluationCase {
  return { name, passed: predicate(results), details };
}

export function evaluateRanking(listings: NormalizedListing[]): RankingEvaluationReport {
  const cases: RankingEvaluationCase[] = [];

  const strictBudget: SearchCriteria = {
    maxRent: 1_000,
    listingTypes: ["room"],
    roomTypes: ["common_room"],
  };
  cases.push(evaluateCase(
    "strict budget never returns over-budget rooms",
    searchListings(listings, strictBudget),
    (results) => results.length > 0 && results.every((result) =>
      result.listing.rentStatus === "valid" &&
      result.listing.monthlyRentSgd !== null &&
      result.listing.monthlyRentSgd <= 1_000,
    ),
    "Every result must have a valid rent at or below S$1,000.",
  ));

  const familyCriteria: SearchCriteria = {
    propertyTypes: ["condo"],
    listingTypes: ["whole_unit"],
    minBedrooms: 3,
    minOccupants: 4,
    requiredAmenities: ["gym"],
  };
  cases.push(evaluateCase(
    "property aliases and lifestyle hard conditions are enforced",
    searchListings(listings, familyCriteria),
    (results) => results.length > 0 && results.every((result) =>
      result.listing.propertyType.toLowerCase() === "condominium" &&
      result.listing.listingType === "whole_unit" &&
      result.listing.bedrooms >= 3 &&
      result.listing.tenantPreferences.maxOccupants >= 4 &&
      result.listing.amenities.some((amenity) => amenity.toLowerCase().includes("gym")),
    ),
    "Condo aliases, whole-unit type, bedrooms, occupancy and gym must all hold.",
  ));

  const commuteCriteria: SearchCriteria = {
    maxRent: 1_500,
    listingTypes: ["room"],
    destination: "NUS",
    commuteLimitMinutes: 30,
    preferredAreas: ["Clementi", "Clementi Park", "Buona Vista", "West Coast", "Queenstown"],
  };
  cases.push(evaluateCase(
    "commute is never falsely marked as verified",
    searchListings(listings, commuteCriteria),
    (results) => results.length > 0 && results.every((result) => {
      const commute = result.evaluation.criteria.find((criterion) => criterion.field === "commute");
      return commute && commute.status !== "met" && result.caveats.some((caveat) => caveat.includes("commute"));
    }),
    "Destination evidence must remain heuristic or unknown because the dataset lacks full routes.",
  ));

  cases.push(evaluateCase(
    "dirty rent data is excluded from public recommendations",
    searchListings(listings, { maxRent: 3_000 }),
    (results) => results.every((result) =>
      result.listing.rentStatus === "valid" && result.listing.monthlyRentSgd !== null,
    ),
    "Invalid and suspicious rent rows must not enter recommendations.",
  ));

  const diverseState = {
    ...createInitialConversationState(),
    maxRent: 2_000,
    listingType: "room" as const,
  };
  const diverse = recommendListings(listings, diverseState, 5);
  cases.push({
    name: "shortlist includes geographic diversity when available",
    passed: new Set(diverse.map((listing) => listing.area)).size >= Math.min(2, diverse.length),
    details: "The shortlist should not use all slots for one neighbourhood when alternatives exist.",
  });

  const passedCount = cases.filter((item) => item.passed).length;
  return {
    ok: passedCount === cases.length,
    caseCount: cases.length,
    passedCount,
    cases,
  };
}
