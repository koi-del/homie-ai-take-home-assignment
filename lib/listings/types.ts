export type RawRent = number | string;

export type RawNearestMrt = {
  station: string;
  line: string;
  walkMinutes: number;
};

export type TenantPreferences = {
  occupantType: string;
  maxOccupants: number;
  gender: string | null;
  nationality: string | null;
};

export type RawListing = {
  id: string;
  title: string;
  propertyType: string;
  listingType: "whole_unit" | "room";
  roomType: "master_room" | "common_room" | null;
  hdbFlatType: string | null;
  bedrooms: number;
  bathrooms: number;
  sizeSqft: number | null;
  district: string | null;
  area: string;
  address: string;
  nearestMrt: RawNearestMrt | null;
  monthlyRentSgd: RawRent;
  deposit: { months: number } | string;
  leaseMinMonths: number;
  availableFrom: string;
  furnishing: string;
  utilitiesIncluded: boolean;
  cookingAllowed: boolean;
  aircon: boolean;
  amenities: string[];
  petFriendly: boolean;
  tenantPreferences: TenantPreferences;
  directOwner: boolean;
  agentFee: string;
  imageCount: number;
  coordinates: { lat: number; lng: number };
  postedDate: string;
  description: string;
};

export type RentStatus = "valid" | "suspicious" | "invalid";
export type AvailabilityKind = "date" | "immediate" | "unknown";

export type DataQualityFlag =
  | "duplicate-id"
  | "suspicious-rent"
  | "invalid-rent"
  | "missing-nearest-mrt"
  | "missing-district"
  | "missing-size"
  | "missing-deposit"
  | "immediate-availability"
  | "unknown-availability"
  | "room-bedroom-contradiction";

export type NormalizedListing = Omit<
  RawListing,
  "monthlyRentSgd" | "deposit" | "availableFrom" | "area" | "district" | "sizeSqft" | "nearestMrt"
> & {
  monthlyRentSgd: number | null;
  rawMonthlyRentSgd: RawRent;
  rentStatus: RentStatus;
  depositMonths: number | null;
  rawDeposit: RawListing["deposit"];
  availableFrom: string;
  availableFromDate: string | null;
  availabilityKind: AvailabilityKind;
  area: string;
  areaKey: string | null;
  district: string | null;
  sizeSqft: number | null;
  nearestMrt: RawNearestMrt | null;
  qualityFlags: DataQualityFlag[];
};

export type SearchCriteria = {
  maxRent?: number;
  budgetFlexible?: boolean;
  areas?: string[];
  preferredAreas?: string[];
  destination?: string;
  commuteLimitMinutes?: number;
  propertyTypes?: string[];
  listingTypes?: Array<RawListing["listingType"]>;
  roomTypes?: Array<NonNullable<RawListing["roomType"]>>;
  bedrooms?: number;
  minBedrooms?: number;
  minSizeSqft?: number;
  minOccupants?: number;
  maxLeaseMonths?: number;
  leaseMode?: "up_to" | "exact";
  furnishingRequired?: "fully" | "partial" | "unfurnished";
  airconRequired?: boolean;
  availableBefore?: string;
  cookingRequired?: boolean;
  petFriendlyRequired?: boolean;
  utilitiesRequired?: boolean;
  requiredAmenities?: string[];
  preferredAmenities?: string[];
};

export type MatchCriterionStatus = "met" | "not_met" | "unknown" | "heuristic";

export type MatchCriterion = {
  field: string;
  requested: string;
  actual: string;
  status: MatchCriterionStatus;
  source: "listing" | "derived";
};

export type ListingFitTier = "exact" | "strong" | "compromise" | "verify";

export type ListingEvaluation = {
  fitTier: ListingFitTier;
  fitScore: number;
  dataConfidence: number;
  criteria: MatchCriterion[];
  matchReasons: string[];
  caveats: string[];
};

export type SearchResult = {
  listing: NormalizedListing;
  matchScore: number;
  matchReasons: string[];
  caveats: string[];
  evaluation: ListingEvaluation;
};
