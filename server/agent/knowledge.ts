import type { NormalizedListing } from "@/lib/listings/types";

function includesAny(value: string, terms: string[]): boolean {
  const key = value.toLowerCase();
  return terms.some((term) => key.includes(term));
}

function catalogNorms(listings: NormalizedListing[]): string[] {
  const searchable = listings.filter(
    (listing) => listing.rentStatus === "valid",
  );
  const leaseCounts = new Map<number, number>();
  const depositCounts = new Map<number, number>();

  for (const listing of searchable) {
    leaseCounts.set(
      listing.leaseMinMonths,
      (leaseCounts.get(listing.leaseMinMonths) ?? 0) + 1,
    );
    if (listing.depositMonths !== null) {
      depositCounts.set(
        listing.depositMonths,
        (depositCounts.get(listing.depositMonths) ?? 0) + 1,
      );
    }
  }

  const commonLease = [...leaseCounts.entries()].sort(
    (left, right) => right[1] - left[1],
  )[0];
  const commonDeposit = [...depositCounts.entries()].sort(
    (left, right) => right[1] - left[1],
  )[0];

  return [
    "Any lease or deposit norm must be described as a pattern in the supplied synthetic catalog, not as current Singapore law or universal market practice.",
    commonLease
      ? `The most common minimum lease in the supplied catalog is ${commonLease[0]} months (${commonLease[1]} listings).`
      : "The supplied catalog does not establish a common minimum lease.",
    commonDeposit
      ? `The most common parsed deposit in the supplied catalog is ${commonDeposit[0]} month(s) (${commonDeposit[1]} listings with that value).`
      : "The supplied catalog does not establish a common deposit.",
  ];
}

export function conceptGuidance(
  userMessage: string,
  listings: NormalizedListing[],
): string[] {
  const guidance: string[] = [];

  if (includesAny(userMessage, ["hdb", "condo", "公寓", "组屋"])) {
    guidance.push(
      "HDB identifies public-housing flats; Condominium identifies private developments that often list shared facilities. Do not claim one is universally better: compare price, privacy, facilities, location, and the user's needs.",
    );
  }

  if (includesAny(userMessage, ["master room", "common room", "主卧", "普通房"])) {
    guidance.push(
      "In this product, master_room and common_room are room-listing categories. The dataset does not provide a reliable private-bathroom flag, so do not infer that a master room definitely has an ensuite bathroom.",
    );
  }

  if (includesAny(userMessage, ["agent fee", "中介费"])) {
    guidance.push(
      "The synthetic listings encode agentFee as none, half_month, or one_month. This says what the listing records, not who is legally obliged to pay; advise the user to confirm the fee, payer, and written terms before committing.",
    );
  }

  if (includesAny(userMessage, ["negotiate", "negotiable", "rent", "谈价", "议价", "降租"])) {
    guidance.push(
      "In a Singapore rental context, a listing marked direct owner only identifies the listing route; it does not prove that rent is negotiable. If an agent is involved, confirm the recorded fee, who pays it, and whether any quoted fee is written into the agreement. The supplied catalog does not establish bargaining flexibility, so suggest asking the advertiser directly about rent, lease length, move-in date, deposit, and fees.",
    );
  }

  if (includesAny(userMessage, ["lease", "deposit", "租期", "押金"])) {
    guidance.push(...catalogNorms(listings));
  }

  if (!guidance.length) {
    guidance.push(
      "Answer at a product-guidance level. Clearly separate supplied synthetic catalog facts from general explanation, and recommend confirming contractual details with the advertiser.",
    );
  }

  return guidance;
}
