import {
  DataQualityFlag,
  NormalizedListing,
  RawListing,
  RentStatus,
} from "./types";

export const REFERENCE_DATE = "2026-07-28";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const IMMEDIATE_VALUES = new Set(["immediate", "asap", "now"]);

function parseRent(value: RawListing["monthlyRentSgd"]): {
  value: number | null;
  status: RentStatus;
} {
  const numericValue =
    typeof value === "number"
      ? value
      : Number(String(value).replace(/[^0-9.]/g, ""));

  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return { value: null, status: "invalid" };
  }

  if (numericValue < 500 || numericValue > 20_000) {
    return { value: numericValue, status: "suspicious" };
  }

  return { value: numericValue, status: "valid" };
}

function parseDeposit(value: RawListing["deposit"]): number | null {
  if (typeof value === "object" && value !== null && Number.isFinite(value.months)) {
    return value.months;
  }

  const match = String(value).match(/(\d+(?:\.\d+)?)\s*month/i);
  return match ? Number(match[1]) : null;
}

function normalizeArea(value: string): { display: string; key: string | null } {
  const display = String(value ?? "").trim();
  return {
    display,
    key: display ? display.toLowerCase() : null,
  };
}

function normalizeAvailability(value: string): {
  kind: NormalizedListing["availabilityKind"];
  date: string | null;
} {
  const raw = String(value ?? "").trim();
  if (DATE_PATTERN.test(raw)) {
    return { kind: "date", date: raw };
  }

  if (IMMEDIATE_VALUES.has(raw.toLowerCase())) {
    return { kind: "immediate", date: null };
  }

  return { kind: "unknown", date: null };
}

export function normalizeListing(raw: RawListing, extraFlags: DataQualityFlag[] = []): NormalizedListing {
  const rent = parseRent(raw.monthlyRentSgd);
  const depositMonths = parseDeposit(raw.deposit);
  const area = normalizeArea(raw.area);
  const availability = normalizeAvailability(raw.availableFrom);
  const qualityFlags = new Set<DataQualityFlag>(extraFlags);

  if (rent.status === "suspicious") qualityFlags.add("suspicious-rent");
  if (rent.status === "invalid") qualityFlags.add("invalid-rent");
  if (!raw.nearestMrt) qualityFlags.add("missing-nearest-mrt");
  if (!raw.district?.trim()) qualityFlags.add("missing-district");
  if (raw.sizeSqft === null || !Number.isFinite(raw.sizeSqft)) qualityFlags.add("missing-size");
  if (depositMonths === null) qualityFlags.add("missing-deposit");
  if (availability.kind === "immediate") qualityFlags.add("immediate-availability");
  if (availability.kind === "unknown") qualityFlags.add("unknown-availability");
  if (raw.listingType === "room" && raw.bedrooms > 1) {
    qualityFlags.add("room-bedroom-contradiction");
  }

  return {
    ...raw,
    monthlyRentSgd: rent.value,
    rawMonthlyRentSgd: raw.monthlyRentSgd,
    rentStatus: rent.status,
    rawDeposit: raw.deposit,
    depositMonths,
    availableFrom: String(raw.availableFrom ?? "").trim(),
    availableFromDate: availability.date,
    availabilityKind: availability.kind,
    area: area.display,
    areaKey: area.key,
    district: raw.district?.trim() || null,
    sizeSqft: raw.sizeSqft === null ? null : raw.sizeSqft,
    qualityFlags: [...qualityFlags],
  };
}

export function normalizeListings(rawListings: RawListing[]): NormalizedListing[] {
  const seenIds = new Set<string>();
  const duplicateIds = new Set<string>();
  for (const listing of rawListings) {
    if (seenIds.has(listing.id)) duplicateIds.add(listing.id);
    seenIds.add(listing.id);
  }

  const emittedIds = new Set<string>();
  return rawListings.flatMap((raw) => {
    if (emittedIds.has(raw.id)) return [];
    emittedIds.add(raw.id);
    return [normalizeListing(raw, duplicateIds.has(raw.id) ? ["duplicate-id"] : [])];
  });
}
