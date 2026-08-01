import rawListings from "@/data/listings.json";
import type { RawListing } from "@/lib/listings/types";
import { normalizeListings } from "@/lib/listings/normalize";
import { evaluateRanking } from "@/server/agent/ranking-evaluation";

const report = evaluateRanking(normalizeListings(rawListings as RawListing[]));
console.log(JSON.stringify(report, null, 2));

if (!report.ok) process.exitCode = 1;
