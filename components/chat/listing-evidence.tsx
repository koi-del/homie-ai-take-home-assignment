import type { ListingRecommendation } from "@/lib/agent/contracts";
import type { MatchCriterion } from "@/lib/listings/types";
import {
  agentFeeLabel,
  fitTierLabel,
  formatRent,
  listingTypeLabel,
  yesNo,
} from "./listing-format";
import { useLocale } from "./locale-context";

function Fact({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function criterionLabel(field: string, zh: boolean): string {
  const labels: Record<string, [string, string]> = {
    budget: ["Budget", "预算"],
    location: ["Location", "居住区域"],
    commute: ["Commute", "通勤"],
    homeType: ["Home type", "房屋类型"],
    bedrooms: ["Bedrooms", "卧室"],
    floorArea: ["Floor area", "面积"],
    occupancy: ["Occupancy", "入住人数"],
    lease: ["Lease", "租期"],
    availability: ["Availability", "可入住时间"],
    furnishing: ["Furnishing", "家具配置"],
    aircon: ["Air conditioning", "空调"],
    cooking: ["Cooking", "做饭"],
    pets: ["Pets", "宠物"],
    utilities: ["Utilities", "水电"],
    amenities: ["Amenities", "设施"],
    preferredAmenities: ["Preferred facilities", "偏好设施"],
  };
  return labels[field]?.[zh ? 1 : 0] ?? field;
}

function criterionStatus(
  status: MatchCriterion["status"],
  zh: boolean,
): { icon: string; label: string } {
  if (status === "met") return { icon: "✓", label: zh ? "已满足" : "Met" };
  if (status === "heuristic") return { icon: "~", label: zh ? "区域推断" : "Heuristic" };
  if (status === "unknown") return { icon: "?", label: zh ? "待验证" : "Unknown" };
  return { icon: "!", label: zh ? "未满足" : "Not met" };
}

export function ListingEvidence({
  listing,
  compared,
  compareDisabled,
  onToggleCompare,
  onAsk,
}: {
  listing: ListingRecommendation;
  compared: boolean;
  compareDisabled: boolean;
  onToggleCompare: () => void;
  onAsk: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const notProvided = zh ? "未提供" : "Not provided";
  const translateEvidence = (value: string) => {
    if (!zh) return value;
    const replacements: Array<[RegExp, string]> = [
      [/ is within your budget$/, " 在你的预算内"],
      [/ matches your location preference$/, " 符合你的区域偏好"],
      [/ is near your stated destination$/, " 靠近你指定的目的地"],
      [/home type matches your request/, "房屋类型符合你的需求"],
      [/ bedroom$/, " 间卧室"],
      [/ bedrooms$/, " 间卧室"],
      [/ is allowed$/, "允许做饭"],
      [/ marked pet-friendly$/, "标记为可养宠物"],
      [/ are included$/, "包含水电"],
      [/ is above your target budget but within the flexible range$/, "高于目标预算，但在可调整范围内"],
      [/ furnishing matches your request$/, "家具配置符合你的需求"],
      [/air conditioning is provided/, "提供空调"],
      [/exact MRT information is not provided/, "地铁站信息未完整提供"],
      [/deposit information is not provided/, "押金信息未提供"],
      [/the room listing has an inconsistent bedroom count/, "房间房源的卧室数量存在不一致"],
    ];
    return replacements.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), value);
  };

  return (
    <article className="listing-evidence">
      <header className="listing-titlebar">
        <div>
          <div className="listing-id-line">
            <span>{listing.id}</span>
            <span>{listing.area}</span>
          </div>
          <h2>{listing.title}</h2>
          <p>{listing.propertyType} · {listingTypeLabel(listing, locale)}</p>
        </div>
        <div className="listing-price">
          <strong>{formatRent(listing.monthlyRentSgd)}</strong>
          <span>{zh ? "每月" : "per month"}</span>
        </div>
        <div className="match-block">
          <strong>{listing.comparisonOnly
            ? (zh ? "对比参考" : "Compare only")
            : fitTierLabel(listing.fitTier, locale)}</strong>
          <span>{listing.matchScore} / 100</span>
          <small>
            {zh ? `数据可信度 ${listing.dataConfidence}%` : `${listing.dataConfidence}% data confidence`}
          </small>
        </div>
      </header>

      {listing.comparisonNote && (
        <p className="listing-comparison-note">
          {zh
            ? "这是户型对比参考，不是当前入住人数条件下的精确匹配："
            : "Comparison reference, not an exact match for the current occupancy brief: "}
          {listing.comparisonNote}
        </p>
      )}

      <div className="evidence-actions">
        <button
          type="button"
          className={`secondary-button ${compared ? "is-active" : ""}`}
          onClick={onToggleCompare}
          disabled={compareDisabled}
        >
          {compared ? (zh ? "移出对比" : "Remove from compare") : (zh ? "加入对比" : "Add to compare")}
        </button>
        <button type="button" className="primary-button" onClick={onAsk}>
          {zh ? "询问这个房源" : "Ask about this home"}
        </button>
      </div>

      <div className="evidence-columns">
        <section aria-labelledby="facts-heading">
          <div className="evidence-section-heading">
            <span className="evidence-index">01</span>
            <div>
            <p className="section-kicker">{zh ? "已提供事实" : "Supplied facts"}</p>
            <h3 id="facts-heading">{zh ? "数据说明" : "What the data says"}</h3>
            </div>
          </div>
          <dl className="facts-grid">
            <Fact label={zh ? "卧室" : "Bedrooms"} value={`${listing.bedrooms}`} />
            <Fact label={zh ? "浴室" : "Bathrooms"} value={`${listing.bathrooms}`} />
            <Fact label={zh ? "面积" : "Floor area"} value={listing.sizeSqft ? `${listing.sizeSqft} ${zh ? "平方英尺" : "sqft"}` : notProvided} />
            <Fact label={zh ? "可入住" : "Available"} value={listing.availableFrom} />
            <Fact label={zh ? "最短租期" : "Minimum lease"} value={`${listing.leaseMinMonths} ${zh ? "个月" : "months"}`} />
            <Fact label={zh ? "家具配置" : "Furnishing"} value={listing.furnishing} />
            <Fact
              label={zh ? "最近地铁" : "Nearest MRT"}
              value={listing.nearestMrt
                ? `${listing.nearestMrt.station} (${listing.nearestMrt.line}) · ${listing.nearestMrt.walkMinutes} min walk`
                : notProvided}
            />
            <Fact
              label={zh ? "房源渠道" : "Listing route"}
              value={listing.directOwner ? (zh ? "房东直租" : "Direct owner") : agentFeeLabel(listing.agentFee, locale)}
            />
            <Fact
              label={zh ? "押金" : "Deposit"}
              value={listing.depositMonths !== null ? `${listing.depositMonths} ${zh ? "个月" : `month${listing.depositMonths === 1 ? "" : "s"}`}` : notProvided}
            />
            <Fact label={zh ? "做饭" : "Cooking"} value={yesNo(listing.cookingAllowed, zh ? "允许" : "Allowed", zh ? "未标明允许" : "Not marked as allowed")} />
            <Fact label={zh ? "宠物" : "Pets"} value={yesNo(listing.petFriendly, zh ? "标记为可养宠物" : "Marked pet-friendly", zh ? "未标明可养宠物" : "Not marked pet-friendly")} />
            <Fact label={zh ? "水电" : "Utilities"} value={yesNo(listing.utilitiesIncluded, zh ? "包含" : "Included", zh ? "未标明包含" : "Not marked as included")} />
          </dl>
        </section>

        <section aria-labelledby="fit-heading">
          <div className="evidence-section-heading">
            <span className="evidence-index">02</span>
            <div>
            <p className="section-kicker">{zh ? "匹配证据" : "Match evidence"}</p>
          <h3 id="fit-heading">{zh ? "为什么适合" : "Why it fits"}</h3>
            </div>
          </div>
          {listing.criteria.length ? (
            <div className="criteria-list" aria-label={zh ? "逐项匹配状态" : "Criterion-by-criterion match status"}>
              {listing.criteria.map((criterion) => {
                const state = criterionStatus(criterion.status, zh);
                return (
                  <div className={`criterion-item criterion-${criterion.status}`} key={criterion.field}>
                    <span className="criterion-icon" aria-hidden="true">{state.icon}</span>
                    <div>
                      <strong>{criterionLabel(criterion.field, zh)}</strong>
                      <span>{state.label} · {criterion.actual}</span>
                      <small>{zh ? "你的要求：" : "Requested: "}{criterion.requested}</small>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
          {listing.matchReasons.length ? (
            <ul className="evidence-list fit-list">
              {listing.matchReasons.map((reason) => (
                <li key={reason}>
                  <span aria-hidden="true">✓</span>
                  <span>{translateEvidence(reason)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="evidence-empty-copy">{zh ? "没有返回具体的匹配理由。" : "No specific match reasons were returned."}</p>
          )}
        </section>

        <section className="verify-section" aria-labelledby="verify-heading">
          <div className="evidence-section-heading">
            <span className="evidence-index">03</span>
            <div>
            <p className="section-kicker">{zh ? "看房前确认" : "Before a viewing"}</p>
            <h3 id="verify-heading">{zh ? "请确认这些事项" : "Verify these points"}</h3>
            </div>
          </div>
          {listing.caveats.length ? (
            <ul className="evidence-list caveat-list">
              {listing.caveats.map((caveat) => (
                <li key={caveat}>
                  <span aria-hidden="true">!</span>
                  <span>{translateEvidence(caveat)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="evidence-empty-copy">
              {zh ? "数据中没有标记明显风险，但仍请确认当前价格、可入住时间和合同条款。" : "No dataset caveats were flagged. Still confirm current price, availability, and contract terms."}
            </p>
          )}
        </section>
      </div>
    </article>
  );
}
