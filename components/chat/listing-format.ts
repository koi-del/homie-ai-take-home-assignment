import type { ListingRecommendation } from "@/lib/agent/contracts";
import type { ListingFitTier } from "@/lib/listings/types";
import type { Locale } from "./language-switch";

export function formatRent(value: number): string {
  return `S$${value.toLocaleString("en-SG")}`;
}

export function listingTypeLabel(listing: ListingRecommendation, locale: Locale = "en"): string {
  if (listing.roomType === "master_room") return locale === "zh" ? "主人房" : "Master room";
  if (listing.roomType === "common_room") return locale === "zh" ? "普通房" : "Common room";
  if (listing.bedrooms === 0) return locale === "zh" ? "单间公寓" : "Studio";
  return locale === "zh" ? `${listing.bedrooms} 居室整租` : `${listing.bedrooms}-bed whole unit`;
}

export function agentFeeLabel(value: string, locale: Locale = "en"): string {
  if (value === "none") return locale === "zh" ? "未标明中介费" : "No agent fee listed";
  if (value === "half_month") return locale === "zh" ? "半个月中介费" : "½-month agent fee";
  if (value === "one_month") return locale === "zh" ? "一个月中介费" : "1-month agent fee";
  return value.replaceAll("_", " ");
}

export function matchLabel(score: number, locale: Locale = "en"): string {
  if (score >= 90) return locale === "zh" ? "高度匹配" : "Strong match";
  if (score >= 75) return locale === "zh" ? "良好匹配" : "Good match";
  return locale === "zh" ? "可能匹配" : "Possible match";
}

export function fitTierLabel(tier: ListingFitTier, locale: Locale = "en"): string {
  const labels: Record<ListingFitTier, [string, string]> = {
    exact: ["Exact fit", "完全匹配"],
    strong: ["Strong fit", "高度适合"],
    compromise: ["Compromise", "存在取舍"],
    verify: ["Verify before deciding", "需要验证"],
  };
  return labels[tier][locale === "zh" ? 1 : 0];
}

export function yesNo(value: boolean, yes: string, no: string): string {
  return value ? yes : no;
}
