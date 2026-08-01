import { getListings } from "@/server/listings/catalog";
import { SearchCriteria } from "@/lib/listings/types";
import { searchListings } from "@/lib/listings/search";
import { REFERENCE_DATE } from "@/lib/listings/normalize";

export const runtime = "nodejs";

function listParam(value: string | null): string[] | undefined {
  if (!value) return undefined;
  const values = value.split(",").map((item) => item.trim()).filter(Boolean);
  return values.length ? values : undefined;
}

function numberParam(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function booleanParam(value: string | null): boolean | undefined {
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const criteria: SearchCriteria = {
    maxRent: numberParam(params.get("maxRent")),
    areas: listParam(params.get("area")),
    propertyTypes: listParam(params.get("propertyType")),
    listingTypes: listParam(params.get("listingType")) as SearchCriteria["listingTypes"],
    roomTypes: listParam(params.get("roomType")) as SearchCriteria["roomTypes"],
    bedrooms: numberParam(params.get("bedrooms")),
    minBedrooms: numberParam(params.get("minBedrooms")),
    minSizeSqft: numberParam(params.get("minSizeSqft")),
    minOccupants: numberParam(params.get("minOccupants")),
    maxLeaseMonths: numberParam(params.get("maxLeaseMonths")),
    availableBefore: params.get("availableBefore") || undefined,
    cookingRequired: booleanParam(params.get("cookingRequired")),
    petFriendlyRequired: booleanParam(params.get("petFriendlyRequired")),
    utilitiesRequired: booleanParam(params.get("utilitiesRequired")),
    requiredAmenities: listParam(params.get("requiredAmenities")),
    preferredAmenities: listParam(params.get("preferredAmenities")),
  };

  const listings = getListings();
  const results = searchListings(listings, criteria).slice(0, 20).map((result) => {
    const { tenantPreferences: _tenantPreferences, ...publicListing } = result.listing;
    return { ...result, listing: publicListing };
  });

  const qualityFlagCounts = listings.reduce<Record<string, number>>((counts, listing) => {
    for (const flag of listing.qualityFlags) {
      counts[flag] = (counts[flag] ?? 0) + 1;
    }
    return counts;
  }, {});

  return Response.json({
    referenceDate: REFERENCE_DATE,
    catalogSize: listings.length,
    returned: results.length,
    criteria,
    qualityFlagCounts,
    results,
  });
}
