import type {
  ConversationState,
  ListingRecommendation,
  RelaxationOption,
} from "@/lib/agent/contracts";
import { searchListings } from "@/lib/listings/search";
import type {
  NormalizedListing,
  SearchCriteria,
  SearchResult,
} from "@/lib/listings/types";

const AMENITY_ALIASES: Record<string, string[]> = {
  gym: ["gym", "fitness"],
  "swimming pool": ["swimming pool", "pool"],
  playground: ["playground"],
  clubhouse: ["clubhouse"],
  jacuzzi: ["jacuzzi"],
  "tennis court": ["tennis court", "tennis"],
  "bbq pit": ["bbq pit", "barbecue", "bbq"],
  security: ["24h security", "security"],
};

const DESTINATION_AREA_HINTS: Array<{
  terms: string[];
  areas: string[];
}> = [
  {
    terms: ["nus", "kent ridge"],
    areas: ["Clementi", "Clementi Park", "Buona Vista", "West Coast", "Queenstown"],
  },
  {
    terms: ["raffles place", "cbd", "city centre", "city center"],
    areas: ["Raffles Place", "Tanjong Pagar", "City Hall", "Bugis", "Tiong Bahru"],
  },
  {
    terms: ["jurong east"],
    areas: ["Jurong East", "Clementi", "Bukit Batok", "Boon Lay"],
  },
  {
    terms: ["bukit timah"],
    areas: ["Bukit Timah", "Upper Bukit Timah", "Holland Village", "Buona Vista"],
  },
];

function normalized(value: string): string {
  return value.trim().toLowerCase();
}

function recognizedAmenities(values: string[]): string[] {
  const found = new Set<string>();

  for (const value of values) {
    const valueKey = normalized(value);
    for (const [canonical, aliases] of Object.entries(AMENITY_ALIASES)) {
      if (aliases.some((alias) => valueKey.includes(alias))) {
        found.add(canonical);
      }
    }
  }

  return [...found];
}

function destinationAreaHints(destination?: string): string[] | undefined {
  if (!destination) return undefined;
  const destinationKey = normalized(destination);
  return DESTINATION_AREA_HINTS.find(({ terms }) =>
    terms.some((term) => destinationKey.includes(term))
  )?.areas;
}

export function stateToSearchCriteria(
  state: ConversationState,
): SearchCriteria {
  return {
    maxRent: state.maxRent,
    budgetFlexible: state.budgetFlexible,
    areas: state.areas.length ? state.areas : undefined,
    preferredAreas: destinationAreaHints(state.destination),
    destination: state.destination,
    commuteLimitMinutes: state.commuteLimitMinutes,
    propertyTypes: state.propertyTypes.length
      ? state.propertyTypes
      : undefined,
    listingTypes: state.listingType ? [state.listingType] : undefined,
    roomTypes: state.roomType ? [state.roomType] : undefined,
    bedrooms: state.bedrooms,
    minSizeSqft: state.minSizeSqft,
    minOccupants: state.occupants,
    maxLeaseMonths: state.leaseMonths,
    leaseMode: state.leaseMode,
    furnishingRequired: state.furnishingRequired,
    airconRequired: state.airconRequired,
    availableBefore: state.moveInDate,
    cookingRequired: state.cookingRequired,
    petFriendlyRequired: state.petFriendlyRequired,
    utilitiesRequired: state.utilitiesRequired,
    requiredAmenities: recognizedAmenities(state.mustHave),
    preferredAmenities: recognizedAmenities(state.niceToHave),
  };
}

export function toListingRecommendation(
  result: SearchResult,
): ListingRecommendation {
  const listing = result.listing;
  if (listing.monthlyRentSgd === null || listing.rentStatus !== "valid") {
    throw new Error("Cannot expose a listing with unreliable rent.");
  }

  return {
    id: listing.id,
    title: listing.title,
    propertyType: listing.propertyType,
    listingType: listing.listingType,
    roomType: listing.roomType,
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    sizeSqft: listing.sizeSqft,
    area: listing.area,
    monthlyRentSgd: listing.monthlyRentSgd,
    depositMonths: listing.depositMonths,
    leaseMinMonths: listing.leaseMinMonths,
    availableFrom: listing.availableFrom,
    furnishing: listing.furnishing,
    aircon: listing.aircon,
    amenities: listing.amenities,
    utilitiesIncluded: listing.utilitiesIncluded,
    cookingAllowed: listing.cookingAllowed,
    petFriendly: listing.petFriendly,
    directOwner: listing.directOwner,
    agentFee: listing.agentFee,
    nearestMrt: listing.nearestMrt,
    matchScore: result.matchScore,
    matchReasons: result.matchReasons,
    caveats: result.caveats,
    fitTier: result.evaluation.fitTier,
    dataConfidence: result.evaluation.dataConfidence,
    criteria: result.evaluation.criteria,
  };
}

export function recommendListings(
  listings: NormalizedListing[],
  state: ConversationState,
  limit = 5,
): ListingRecommendation[] {
  return recommendCriteria(listings, stateToSearchCriteria(state), limit);
}

/**
 * Search the two concrete home-type paths when a user asks for a comparison
 * before choosing between them. The active brief remains unchanged; each
 * path is evaluated against the same budget, area, property and lifestyle
 * constraints so the UI can show an honest side-by-side choice.
 */
export function recommendHomeTypeAlternatives(
  listings: NormalizedListing[],
  state: ConversationState,
  perTypeLimit = 2,
): ListingRecommendation[] {
  const baseCriteria = stateToSearchCriteria(state);
  const wholeUnit = recommendCriteria(
    listings,
    {
      ...baseCriteria,
      listingTypes: ["whole_unit"],
      roomTypes: undefined,
    },
    perTypeLimit,
  );
  const masterRoom = recommendCriteria(
    listings,
    {
      ...baseCriteria,
      listingTypes: ["room"],
      roomTypes: ["master_room"],
      // Keep a comparison path visible for couples even when supplied room
      // capacity data does not make it an exact fit for two occupants.
      minOccupants: undefined,
    },
    perTypeLimit,
  );

  const masterRoomForComparison = masterRoom.map((recommendation) => {
    const source = listings.find((listing) => listing.id === recommendation.id);
    const maxOccupants = source?.tenantPreferences.maxOccupants;
    const hasOccupancyMismatch = state.occupants !== undefined &&
      maxOccupants !== undefined &&
      maxOccupants < state.occupants;

    if (!hasOccupancyMismatch) return recommendation;

    const comparisonNote = `Shown for home-type comparison only: supplied data marks this room for up to ${maxOccupants} occupant${maxOccupants === 1 ? "" : "s"}, while the brief has ${state.occupants} occupants. Confirm whether two occupants are accepted before considering it.`;
    return {
      ...recommendation,
      comparisonOnly: true,
      comparisonNote,
      matchScore: Math.min(recommendation.matchScore, 65),
      fitTier: "compromise" as const,
      matchReasons: [...recommendation.matchReasons, `Occupancy is marked for up to ${maxOccupants}; confirm whether ${state.occupants} occupants are accepted.`],
      caveats: [...recommendation.caveats, comparisonNote],
      criteria: [
        ...recommendation.criteria,
        {
          field: "occupancy",
          requested: `${state.occupants} occupants`,
          actual: `supplied limit: ${maxOccupants}`,
          status: "not_met" as const,
          source: "listing" as const,
        },
      ],
    };
  });

  const alternatives: ListingRecommendation[] = [];
  for (let index = 0; index < perTypeLimit; index += 1) {
    if (wholeUnit[index]) alternatives.push(wholeUnit[index]);
    if (masterRoomForComparison[index]) alternatives.push(masterRoomForComparison[index]);
  }
  return alternatives;
}

function recommendCriteria(
  listings: NormalizedListing[],
  criteria: SearchCriteria,
  limit: number,
): ListingRecommendation[] {
  const ranked = searchListings(listings, criteria);
  const selected: SearchResult[] = [];
  const areaCounts = new Map<string, number>();

  for (const result of ranked) {
    if (selected.length >= limit) break;
    const areaKey = result.listing.areaKey ?? result.listing.area.toLowerCase();
    const currentCount = areaCounts.get(areaKey) ?? 0;
    if (currentCount >= 2) continue;
    selected.push(result);
    areaCounts.set(areaKey, currentCount + 1);
  }

  // If the catalog only contains one or two neighbourhoods, fill the remaining
  // slots with the next best results instead of returning fewer than requested.
  for (const result of ranked) {
    if (selected.length >= limit) break;
    if (selected.some((item) => item.listing.id === result.listing.id)) continue;
    selected.push(result);
  }

  return selected
    .map(toListingRecommendation);
}

/**
 * Select the closest supplied MRT option from the current shortlist, not from
 * a stale selected card. The catalog only knows station walk minutes, so this
 * deliberately does not pretend to calculate a door-to-door commute.
 */
export function recommendationClosestToMrt(
  listings: NormalizedListing[],
  state: ConversationState,
): ListingRecommendation | undefined {
  const currentIds = new Set(state.lastRecommendedListingIds);
  const ranked = currentIds.size > 0
    ? [...currentIds]
      .map((id) => recommendationForListing(listings, id, state))
      .filter((listing): listing is ListingRecommendation => Boolean(listing))
    : searchListings(listings, stateToSearchCriteria(state)).map(toListingRecommendation);

  return ranked.sort((left, right) => {
    const leftWalk = left.nearestMrt?.walkMinutes ?? Number.POSITIVE_INFINITY;
    const rightWalk = right.nearestMrt?.walkMinutes ?? Number.POSITIVE_INFINITY;
    return leftWalk - rightWalk || right.matchScore - left.matchScore;
  })[0] ?? recommendListings(listings, state, 1)[0];
}

export function recommendationForListing(
  listings: NormalizedListing[],
  id: string,
  state: ConversationState,
): ListingRecommendation | undefined {
  const listing = listings.find((candidate) => candidate.id === id);
  if (!listing) return undefined;

  const ranked = searchListings(listings, stateToSearchCriteria(state)).find(
    (result) => result.listing.id === id,
  );
  if (ranked) return toListingRecommendation(ranked);

  const standalone = searchListings([listing], {})[0];
  return standalone ? toListingRecommendation(standalone) : undefined;
}

type RelaxationCandidate = {
  field: string;
  label: string;
  criteria: SearchCriteria;
};

function relaxationCost(field: string, criteria: SearchCriteria, candidate: RelaxationCandidate): "low" | "medium" | "high" {
  if (field === "maxRent" && criteria.maxRent !== undefined && candidate.criteria.maxRent !== undefined) {
    const increase = (candidate.criteria.maxRent - criteria.maxRent) / criteria.maxRent;
    if (increase <= 0.1) return "low";
    if (increase <= 0.25) return "medium";
    return "high";
  }

  if (["moveInDate", "mustHave", "niceToHave"].includes(field)) return "low";
  if (["areas", "propertyTypes", "minSizeSqft", "leaseMonths", "furnishingRequired", "airconRequired"].includes(field)) return "medium";
  return "high";
}

function relaxationExplanation(field: string, cost: "low" | "medium" | "high"): string {
  const costText = cost === "low" ? "small" : cost === "medium" ? "moderate" : "substantial";
  const explanations: Record<string, string> = {
    maxRent: "Changes the monthly cost and may be the most direct way to unlock more listings.",
    areas: "Changes where you would live and may affect commute convenience.",
    propertyTypes: "Changes the type of home while keeping other requirements in place.",
    listingType: "Changes the privacy and space trade-off between a room and a whole unit.",
    bedrooms: "Changes the amount of private space available.",
    minSizeSqft: "Accepts a smaller home while preserving the requested area and budget.",
    leaseMonths: "Accepts a longer minimum commitment from the advertiser.",
    moveInDate: "Accepts a later move-in date.",
    cookingRequired: "May require changing your daily living arrangement.",
    petFriendlyRequired: "May require confirming pet acceptance directly with the advertiser.",
    utilitiesRequired: "Moves utilities outside the advertised rent.",
    mustHave: "Turns a required facility into a preference.",
    furnishingRequired: "Accepts a different furnishing level.",
    airconRequired: "Accepts a home without the requested air conditioning.",
  };
  return `${costText} change cost. ${explanations[field] ?? "Changes one current requirement."}`;
}

export function diagnoseNoMatches(
  listings: NormalizedListing[],
  state: ConversationState,
): RelaxationOption[] {
  const criteria = stateToSearchCriteria(state);
  const baselineCount = searchListings(listings, criteria).length;
  const candidates: RelaxationCandidate[] = [];

  if (criteria.maxRent !== undefined) {
    const withoutBudget = searchListings(listings, {
      ...criteria,
      maxRent: undefined,
    });
    const nextAffordableRent = withoutBudget
      .map((result) => result.listing.monthlyRentSgd)
      .filter((rent): rent is number => rent !== null && rent > criteria.maxRent!)
      .sort((left, right) => left - right)[0];

    if (nextAffordableRent !== undefined) {
      candidates.push({
        field: "maxRent",
        label: "Raise the budget to S$" + nextAffordableRent.toLocaleString(),
        criteria: { ...criteria, maxRent: nextAffordableRent },
      });
    }
  }

  if (criteria.areas?.length) {
    candidates.push({
      field: "areas",
      label: "Consider other neighbourhoods",
      criteria: { ...criteria, areas: undefined },
    });
  }

  if (criteria.propertyTypes?.length) {
    candidates.push({
      field: "propertyTypes",
      label: "Consider other property types",
      criteria: { ...criteria, propertyTypes: undefined },
    });
  }

  if (criteria.listingTypes?.length || criteria.roomTypes?.length) {
    candidates.push({
      field: "listingType",
      label: "Consider both rooms and whole units",
      criteria: {
        ...criteria,
        listingTypes: undefined,
        roomTypes: undefined,
      },
    });
  }

  if (criteria.bedrooms !== undefined) {
    candidates.push({
      field: "bedrooms",
      label: "Relax the bedroom count",
      criteria: { ...criteria, bedrooms: undefined },
    });
  }

  if (criteria.minSizeSqft !== undefined) {
    candidates.push({
      field: "minSizeSqft",
      label: "Accept a smaller floor area",
      criteria: { ...criteria, minSizeSqft: undefined },
    });
  }

  if (criteria.maxLeaseMonths !== undefined) {
    candidates.push({
      field: "leaseMonths",
      label: "Accept a longer minimum lease",
      criteria: { ...criteria, maxLeaseMonths: undefined },
    });
  }

  if (criteria.furnishingRequired) {
    candidates.push({
      field: "furnishingRequired",
      label: "Accept another furnishing level",
      criteria: { ...criteria, furnishingRequired: undefined },
    });
  }

  if (criteria.airconRequired) {
    candidates.push({
      field: "airconRequired",
      label: "Accept homes without air conditioning",
      criteria: { ...criteria, airconRequired: undefined },
    });
  }

  if (criteria.availableBefore) {
    candidates.push({
      field: "moveInDate",
      label: "Accept a later availability date",
      criteria: { ...criteria, availableBefore: undefined },
    });
  }

  for (const [field, label, key] of [
    ["cookingRequired", "Relax the cooking requirement", "cookingRequired"],
    ["petFriendlyRequired", "Relax the pet-friendly requirement", "petFriendlyRequired"],
    ["utilitiesRequired", "Allow utilities to be charged separately", "utilitiesRequired"],
  ] as const) {
    if (criteria[key]) {
      candidates.push({
        field,
        label,
        criteria: { ...criteria, [key]: undefined },
      });
    }
  }

  if (criteria.requiredAmenities?.length) {
    candidates.push({
      field: "mustHave",
      label: "Treat facilities as preferences instead of requirements",
      criteria: { ...criteria, requiredAmenities: undefined },
    });
  }

  return candidates
    .map((candidate) => {
      const availableCount = searchListings(listings, candidate.criteria).length;
      const cost = relaxationCost(candidate.field, criteria, candidate);
      return {
        field: candidate.field,
        label: candidate.label,
        availableCount,
        addedCount: Math.max(0, availableCount - baselineCount),
        cost,
        explanation: relaxationExplanation(candidate.field, cost),
        recommendations: recommendCriteria(listings, candidate.criteria, 3),
      };
    })
    .filter((candidate) => candidate.availableCount > baselineCount)
    .sort((left, right) => {
      const rank = { low: 0, medium: 1, high: 2 } as const;
      return rank[left.cost] - rank[right.cost] || right.addedCount - left.addedCount;
    })
    .slice(0, 5);
}
