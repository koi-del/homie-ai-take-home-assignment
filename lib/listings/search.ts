import {
  ListingEvaluation,
  MatchCriterion,
  NormalizedListing,
  SearchCriteria,
  SearchResult,
} from "./types";

const AREA_ALIASES: Record<string, string[]> = {
  cbd: ["raffles place", "tanjong pagar", "city hall", "bugis", "orchard"],
  central: ["raffles place", "tanjong pagar", "city hall", "bugis", "orchard", "novena", "tiong bahru"],
  east: ["bedok", "tampines", "eunos", "katong", "marine parade", "pasir ris", "changi"],
  west: ["jurong east", "clementi", "buona vista", "west coast", "boon lay", "bukit batok"],
};

const PROPERTY_TYPE_ALIASES: Record<string, string> = {
  condo: "condominium",
  condominium: "condominium",
  hdb: "hdb",
  landed: "landed",
  "serviced apartment": "serviced apartment",
  "service apartment": "serviced apartment",
};

const FLEXIBLE_BUDGET_BUFFER = 0.25;

function key(value: string): string {
  return value.trim().toLowerCase();
}

function propertyTypeKey(value: string): string {
  const normalized = key(value);
  return PROPERTY_TYPE_ALIASES[normalized] ?? normalized;
}

function amenityMatches(listing: NormalizedListing, requested: string): boolean {
  const requestedKey = key(requested);
  return listing.amenities.some((amenity) => {
    const amenityKey = key(amenity);
    return amenityKey === requestedKey ||
      amenityKey.includes(requestedKey) ||
      requestedKey.includes(amenityKey);
  });
}

function expandedAreaKeys(areas: string[] = []): string[] {
  return [...new Set(areas.flatMap((area) => {
    const areaKey = key(area);
    return [areaKey, ...(AREA_ALIASES[areaKey] ?? [])];
  }))];
}

function hasAreaMatch(listing: NormalizedListing, areas: string[] = []): boolean {
  if (!areas.length) return true;
  return Boolean(listing.areaKey && expandedAreaKeys(areas).includes(listing.areaKey));
}

function isDateAvailable(listing: NormalizedListing, before: string): boolean {
  if (listing.availabilityKind === "immediate") return true;
  return listing.availabilityKind === "date" && Boolean(listing.availableFromDate && listing.availableFromDate <= before);
}

function hardConstraintFailures(listing: NormalizedListing, criteria: SearchCriteria): string[] {
  const failures: string[] = [];
  if (listing.rentStatus !== "valid") failures.push("listing rent is not reliable");
  if (criteria.maxRent !== undefined && listing.monthlyRentSgd === null) {
    failures.push("rent is not available");
  } else if (criteria.maxRent !== undefined && !criteria.budgetFlexible && listing.monthlyRentSgd! > criteria.maxRent) {
    failures.push("over budget");
  } else if (
    criteria.maxRent !== undefined &&
    criteria.budgetFlexible &&
    listing.monthlyRentSgd! > criteria.maxRent * (1 + FLEXIBLE_BUDGET_BUFFER)
  ) {
    failures.push("outside flexible budget range");
  }
  if (!hasAreaMatch(listing, criteria.areas)) failures.push("outside requested area");
  if (criteria.propertyTypes?.length && !criteria.propertyTypes.map(propertyTypeKey).includes(propertyTypeKey(listing.propertyType))) {
    failures.push("property type does not match");
  }
  if (criteria.listingTypes?.length && !criteria.listingTypes.includes(listing.listingType)) {
    failures.push("whole-unit/room type does not match");
  }
  if (criteria.roomTypes?.length && (!listing.roomType || !criteria.roomTypes.includes(listing.roomType))) {
    failures.push("room type does not match");
  }
  if (criteria.bedrooms !== undefined && listing.bedrooms !== criteria.bedrooms) failures.push("bedroom count does not match");
  if (criteria.minBedrooms !== undefined && listing.bedrooms < criteria.minBedrooms) failures.push("not enough bedrooms");
  if (
    criteria.minSizeSqft !== undefined &&
    (listing.sizeSqft === null || listing.sizeSqft < criteria.minSizeSqft)
  ) {
    failures.push("floor area does not meet the minimum");
  }
  if (
    criteria.minOccupants !== undefined &&
    listing.tenantPreferences.maxOccupants < criteria.minOccupants
  ) {
    failures.push("occupancy limit is too low");
  }
  if (
    criteria.maxLeaseMonths !== undefined &&
    ((criteria.leaseMode ?? "up_to") === "exact"
      ? listing.leaseMinMonths !== criteria.maxLeaseMonths
      : listing.leaseMinMonths > criteria.maxLeaseMonths)
  ) {
    failures.push(criteria.leaseMode === "exact" ? "minimum lease is not exact" : "minimum lease is too long");
  }
  if (criteria.furnishingRequired && listing.furnishing !== criteria.furnishingRequired) {
    failures.push("furnishing does not match");
  }
  if (criteria.airconRequired && !listing.aircon) failures.push("air conditioning is not provided");
  if (criteria.availableBefore && !isDateAvailable(listing, criteria.availableBefore)) {
    failures.push("not available by requested date");
  }
  if (criteria.cookingRequired && !listing.cookingAllowed) failures.push("cooking is not allowed");
  if (criteria.petFriendlyRequired && !listing.petFriendly) failures.push("not marked pet-friendly");
  if (criteria.utilitiesRequired && !listing.utilitiesIncluded) failures.push("utilities are not included");
  if (
    criteria.requiredAmenities?.some(
      (amenity) => !amenityMatches(listing, amenity),
    )
  ) {
    failures.push("required amenities are missing");
  }
  return failures;
}

function addReason(reasons: string[], reason: string) {
  if (!reasons.includes(reason)) reasons.push(reason);
}

function addCriterion(
  criteria: MatchCriterion[],
  criterion: MatchCriterion,
): void {
  if (criteria.some((item) => item.field === criterion.field)) return;
  criteria.push(criterion);
}

function qualityFlagLabel(flag: NormalizedListing["qualityFlags"][number]): string {
  const labels: Record<typeof flag, string> = {
    "duplicate-id": "duplicate listing ID",
    "suspicious-rent": "rent looks unusual",
    "invalid-rent": "rent is invalid",
    "missing-nearest-mrt": "nearest MRT is missing",
    "missing-district": "district is missing",
    "missing-size": "floor area is missing",
    "missing-deposit": "deposit is missing",
    "immediate-availability": "immediate availability should be confirmed",
    "unknown-availability": "availability format is unclear",
    "room-bedroom-contradiction": "room and bedroom fields conflict",
  };
  return labels[flag];
}

function dataConfidence(listing: NormalizedListing): number {
  const penalties = listing.qualityFlags.reduce((total, flag) => {
    if (flag === "invalid-rent" || flag === "suspicious-rent") return total + 20;
    if (flag === "room-bedroom-contradiction" || flag === "duplicate-id") return total + 12;
    return total + 6;
  }, 0);

  return Math.max(40, 100 - penalties);
}

function criterionStatusLabel(status: MatchCriterion["status"]): string {
  if (status === "met") return "verified";
  if (status === "heuristic") return "area-based indication only";
  if (status === "unknown") return "not verifiable from supplied data";
  return "not met";
}

function scoreListing(listing: NormalizedListing, criteria: SearchCriteria): {
  evaluation: ListingEvaluation;
} {
  const dimensions: number[] = [];
  const reasons: string[] = [];
  const caveats = listing.qualityFlags.map(qualityFlagLabel);
  const evidence: MatchCriterion[] = [];

  if (criteria.maxRent !== undefined) {
    const rentRatio = (listing.monthlyRentSgd ?? criteria.maxRent) / criteria.maxRent;
    const overBudget = rentRatio > 1;
    const overBudgetRatio = Math.max(0, rentRatio - 1);
    const budgetDimension = overBudget
      ? Math.max(0.35, 0.75 - (overBudgetRatio / FLEXIBLE_BUDGET_BUFFER) * 0.35)
      : 0.75 + Math.max(0, 1 - rentRatio) * 0.25;
    dimensions.push(budgetDimension);
    addCriterion(evidence, {
      field: "budget",
      requested: criteria.budgetFlexible
        ? "around S$" + criteria.maxRent.toLocaleString()
        : "up to S$" + criteria.maxRent.toLocaleString(),
      actual: "S$" + (listing.monthlyRentSgd ?? 0).toLocaleString(),
      status: overBudget ? "heuristic" : "met",
      source: "listing",
    });
    if (listing.monthlyRentSgd !== null) {
      addReason(
        reasons,
        overBudget
          ? "S$" + listing.monthlyRentSgd.toLocaleString() + " is above your target budget but within the flexible range"
          : "S$" + listing.monthlyRentSgd.toLocaleString() + " is within your budget",
      );
    }
  }

  if (criteria.areas?.length) {
    dimensions.push(1);
    addCriterion(evidence, {
      field: "location",
      requested: criteria.areas.join(", "),
      actual: listing.area,
      status: "met",
      source: "listing",
    });
    if (hasAreaMatch(listing, criteria.areas)) {
      addReason(reasons, listing.area + " matches your location preference");
    }
  }

  if (criteria.preferredAreas?.length) {
    const destinationMatch = hasAreaMatch(listing, criteria.preferredAreas);
    dimensions.push(destinationMatch ? 1 : 0.35);
    addCriterion(evidence, {
      field: "commute",
      requested: criteria.destination
        ? `${criteria.destination}${criteria.commuteLimitMinutes ? ` within ${criteria.commuteLimitMinutes} minutes` : ""}`
        : "near the stated destination",
      actual: listing.nearestMrt
        ? `${listing.area}; ${listing.nearestMrt.station} MRT, ${listing.nearestMrt.walkMinutes}-min walk`
        : `${listing.area}; nearest MRT not provided`,
      status: destinationMatch ? "heuristic" : "unknown",
      source: "derived",
    });
    if (destinationMatch) {
      addReason(reasons, listing.area + " is near your stated destination");
    }
  }

  if (criteria.destination && !criteria.preferredAreas?.length) {
    addCriterion(evidence, {
      field: "commute",
      requested: `${criteria.destination}${criteria.commuteLimitMinutes ? ` within ${criteria.commuteLimitMinutes} minutes` : ""}`,
      actual: listing.nearestMrt
        ? `${listing.nearestMrt.station} MRT, ${listing.nearestMrt.walkMinutes}-min walk`
        : "nearest MRT not provided",
      status: "unknown",
      source: "derived",
    });
  }

  if (criteria.listingTypes?.length || criteria.propertyTypes?.length || criteria.roomTypes?.length) {
    dimensions.push(1);
    addCriterion(evidence, {
      field: "homeType",
      requested: [
        ...(criteria.propertyTypes ?? []),
        ...(criteria.listingTypes ?? []),
        ...(criteria.roomTypes ?? []),
      ].join(", "),
      actual: `${listing.propertyType} · ${listing.listingType}${listing.roomType ? ` · ${listing.roomType}` : ""}`,
      status: "met",
      source: "listing",
    });
    addReason(reasons, "home type matches your request");
  }

  if (criteria.bedrooms !== undefined || criteria.minBedrooms !== undefined) {
    dimensions.push(1);
    addCriterion(evidence, {
      field: "bedrooms",
      requested: criteria.bedrooms !== undefined ? String(criteria.bedrooms) : `at least ${criteria.minBedrooms}`,
      actual: String(listing.bedrooms),
      status: "met",
      source: "listing",
    });
    addReason(reasons, String(listing.bedrooms) + " bedroom" + (listing.bedrooms === 1 ? "" : "s"));
  }

  if (criteria.minSizeSqft !== undefined) {
    dimensions.push(1);
    addCriterion(evidence, {
      field: "floorArea",
      requested: `at least ${criteria.minSizeSqft} sqft`,
      actual: listing.sizeSqft === null ? "not provided" : `${listing.sizeSqft} sqft`,
      status: "met",
      source: "listing",
    });
    addReason(
      reasons,
      (listing.sizeSqft ?? 0).toLocaleString() + " sqft meets your space requirement",
    );
  }

  if (criteria.minOccupants !== undefined) {
    dimensions.push(1);
    addCriterion(evidence, {
      field: "occupancy",
      requested: `supports ${criteria.minOccupants} tenant${criteria.minOccupants === 1 ? "" : "s"}`,
      actual: `up to ${listing.tenantPreferences.maxOccupants}`,
      status: "met",
      source: "listing",
    });
    addReason(
      reasons,
      "occupancy limit supports " + String(criteria.minOccupants) + " tenant" +
        (criteria.minOccupants === 1 ? "" : "s"),
    );
  }

  if (criteria.maxLeaseMonths !== undefined) {
    dimensions.push(1);
    addCriterion(evidence, {
      field: "lease",
      requested: criteria.leaseMode === "exact"
        ? `exactly ${criteria.maxLeaseMonths} months`
        : `up to ${criteria.maxLeaseMonths} months`,
      actual: `${listing.leaseMinMonths}-month minimum`,
      status: "met",
      source: "listing",
    });
    addReason(
      reasons,
      String(listing.leaseMinMonths) + "-month minimum lease " +
        (criteria.leaseMode === "exact" ? "matches your requested term" : "fits your timeline"),
    );
  }

  if (criteria.furnishingRequired) {
    dimensions.push(1);
    addCriterion(evidence, {
      field: "furnishing",
      requested: criteria.furnishingRequired,
      actual: listing.furnishing,
      status: "met",
      source: "listing",
    });
    addReason(reasons, listing.furnishing + " furnishing matches your request");
  }

  if (criteria.airconRequired) {
    dimensions.push(1);
    addCriterion(evidence, {
      field: "aircon",
      requested: "air conditioning required",
      actual: listing.aircon ? "provided" : "not provided",
      status: "met",
      source: "listing",
    });
    addReason(reasons, "air conditioning is provided");
  }

  if (criteria.availableBefore) {
    dimensions.push(1);
    addCriterion(evidence, {
      field: "availability",
      requested: `available by ${criteria.availableBefore}`,
      actual: listing.availabilityKind === "immediate" ? "immediate" : listing.availableFrom,
      status: "met",
      source: "listing",
    });
    addReason(reasons, listing.availabilityKind === "immediate" ? "available immediately" : "available from " + listing.availableFrom);
  }

  const lifestyleRequirements = [
    criteria.cookingRequired ? ["cooking", "cooking is allowed", listing.cookingAllowed] : null,
    criteria.petFriendlyRequired ? ["pets", "marked pet-friendly", listing.petFriendly] : null,
    criteria.utilitiesRequired ? ["utilities", "utilities are included", listing.utilitiesIncluded] : null,
  ].filter((value): value is [string, string, boolean] => Boolean(value));

  if (lifestyleRequirements.length) {
    dimensions.push(1);
    for (const [field, reason, value] of lifestyleRequirements) {
      addCriterion(evidence, {
        field,
        requested: "required",
        actual: value ? "provided" : "not provided",
        status: value ? "met" : "not_met",
        source: "listing",
      });
      if (value) addReason(reasons, reason);
    }
  }

  if (criteria.requiredAmenities?.length) {
    dimensions.push(1);
    addCriterion(evidence, {
      field: "amenities",
      requested: criteria.requiredAmenities.join(", "),
      actual: criteria.requiredAmenities.join(", "),
      status: "met",
      source: "listing",
    });
    addReason(
      reasons,
      "includes required amenities: " + criteria.requiredAmenities.join(", "),
    );
  }

  if (criteria.preferredAmenities?.length) {
    const matchedAmenities = criteria.preferredAmenities.filter((amenity) =>
      amenityMatches(listing, amenity),
    );
    dimensions.push(matchedAmenities.length / criteria.preferredAmenities.length);
    addCriterion(evidence, {
      field: "preferredAmenities",
      requested: criteria.preferredAmenities.join(", "),
      actual: matchedAmenities.length ? matchedAmenities.join(", ") : "none matched",
      status: matchedAmenities.length ? "met" : "not_met",
      source: "listing",
    });
    if (matchedAmenities.length) {
      addReason(
        reasons,
        "includes preferred amenities: " + matchedAmenities.join(", "),
      );
    }
  }

  if (listing.nearestMrt) addReason(reasons, String(listing.nearestMrt.walkMinutes) + "-min walk to " + listing.nearestMrt.station + " MRT");
  if (!listing.nearestMrt) caveats.push("exact MRT information is not provided");
  if (listing.depositMonths === null) caveats.push("deposit information is not provided");
  if (listing.qualityFlags.includes("room-bedroom-contradiction")) {
    caveats.push("the room listing has an inconsistent bedroom count");
  }

  if (criteria.destination || criteria.commuteLimitMinutes) {
    caveats.push("full end-to-end commute time cannot be verified from the supplied listing data");
  }

  if (criteria.budgetFlexible && listing.monthlyRentSgd !== null && listing.monthlyRentSgd > criteria.maxRent!) {
    caveats.push("this listing is above the target budget and is shown only because the budget was marked flexible");
  }

  const confidence = dataConfidence(listing);
  const average = dimensions.length
    ? dimensions.reduce((total, value) => total + value, 0) / dimensions.length
    : 0.5;
  const score = Math.round(average * 100);
  const requiresVerification = evidence.some(
    (criterion) => criterion.status === "unknown" || criterion.status === "heuristic",
  ) || confidence < 85;
  const fitTier = requiresVerification
    ? (score >= 75 ? "verify" : "compromise")
    : score >= 90
      ? "exact"
      : score >= 75
        ? "strong"
        : "compromise";

  for (const criterion of evidence) {
    if (criterion.status === "unknown" || criterion.status === "heuristic") {
      caveats.push(`${criterion.field}: ${criterionStatusLabel(criterion.status)}`);
    }
  }

  return {
    evaluation: {
      fitTier,
      fitScore: score,
      dataConfidence: confidence,
      criteria: evidence,
      matchReasons: reasons.slice(0, 5),
      caveats: [...new Set(caveats)],
    },
  };
}

export function searchListings(listings: NormalizedListing[], criteria: SearchCriteria = {}): SearchResult[] {
  return listings
    .filter((listing) => hardConstraintFailures(listing, criteria).length === 0)
    .map((listing) => {
      const evaluation = scoreListing(listing, criteria).evaluation;
      return {
        listing,
        matchScore: evaluation.fitScore,
        matchReasons: evaluation.matchReasons,
        caveats: evaluation.caveats,
        evaluation,
      };
    })
    .sort((a, b) =>
      b.matchScore - a.matchScore ||
      b.evaluation.dataConfidence - a.evaluation.dataConfidence ||
      (a.listing.monthlyRentSgd ?? Infinity) - (b.listing.monthlyRentSgd ?? Infinity),
    );
}
