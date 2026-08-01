import "server-only";

import rawListings from "@/data/listings.json";
import { normalizeListings } from "@/lib/listings/normalize";
import { NormalizedListing, RawListing } from "@/lib/listings/types";

const catalog = normalizeListings(rawListings as RawListing[]);

export function getListings(): NormalizedListing[] {
  return catalog;
}

export function getListingById(id: string): NormalizedListing | undefined {
  return catalog.find((listing) => listing.id === id);
}
