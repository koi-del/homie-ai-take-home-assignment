import { Fragment } from "react";
import type { ListingRecommendation } from "@/lib/agent/contracts";
import {
  agentFeeLabel,
  fitTierLabel,
  formatRent,
  listingTypeLabel,
  yesNo,
} from "./listing-format";
import { useLocale } from "./locale-context";

type ComparisonRow = {
  label: string;
  section?: string;
  value: (listing: ListingRecommendation) => string;
};

const rows: ComparisonRow[] = [
  { section: "Decision", label: "Monthly rent", value: (item) => `${formatRent(item.monthlyRentSgd)} / mo` },
  { label: "Match", value: (item) => `${fitTierLabel(item.fitTier)} · ${item.matchScore}/100` },
  { label: "Area", value: (item) => item.area },
  { label: "Home type", value: (item) => `${item.propertyType} · ${listingTypeLabel(item)}` },
  { section: "Space & timing", label: "Bedrooms / baths", value: (item) => `${item.bedrooms} bed · ${item.bathrooms} bath` },
  { label: "Floor area", value: (item) => item.sizeSqft ? `${item.sizeSqft} sqft` : "Not provided" },
  { label: "Available", value: (item) => item.availableFrom },
  { label: "Minimum lease", value: (item) => `${item.leaseMinMonths} months` },
  { label: "Furnishing", value: (item) => item.furnishing },
  {
    section: "Location",
    label: "Nearest MRT",
    value: (item) => item.nearestMrt
      ? `${item.nearestMrt.station} (${item.nearestMrt.line})`
      : "Not provided",
  },
  {
    label: "Walk to MRT",
    value: (item) => item.nearestMrt ? `${item.nearestMrt.walkMinutes} min` : "Not provided",
  },
  { section: "Terms & lifestyle", label: "Utilities", value: (item) => yesNo(item.utilitiesIncluded, "Included", "Not marked included") },
  { label: "Cooking", value: (item) => yesNo(item.cookingAllowed, "Allowed", "Not marked allowed") },
  { label: "Pets", value: (item) => yesNo(item.petFriendly, "Pet-friendly", "Not marked pet-friendly") },
  { label: "Listing route", value: (item) => item.directOwner ? "Direct owner" : agentFeeLabel(item.agentFee) },
  {
    label: "Deposit",
    value: (item) => item.depositMonths !== null
      ? `${item.depositMonths} month${item.depositMonths === 1 ? "" : "s"}`
      : "Not provided",
  },
  { section: "Risk check", label: "Points to verify", value: (item) => `${item.caveats.length} flagged` },
];

export function ComparisonTable({
  listings,
  onRemove,
  onSelect,
  onBack,
}: {
  listings: ListingRecommendation[];
  onRemove: (id: string) => void;
  onSelect: (id: string) => void;
  onBack: () => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const localizedRows: ComparisonRow[] = rows.map((row) => ({
    ...row,
    section: row.section === "Decision" ? (zh ? "决策" : row.section)
      : row.section === "Space & timing" ? (zh ? "空间与时间" : row.section)
        : row.section === "Location" ? (zh ? "位置" : row.section)
          : row.section === "Terms & lifestyle" ? (zh ? "条款与生活" : row.section)
            : row.section === "Risk check" ? (zh ? "风险检查" : row.section) : row.section,
    label: row.label === "Monthly rent" ? (zh ? "月租" : row.label)
      : row.label === "Match" ? (zh ? "匹配度" : row.label)
        : row.label === "Area" ? (zh ? "区域" : row.label)
          : row.label === "Home type" ? (zh ? "房屋类型" : row.label)
            : row.label === "Bedrooms / baths" ? (zh ? "卧室 / 浴室" : row.label)
              : row.label === "Floor area" ? (zh ? "面积" : row.label)
                : row.label === "Available" ? (zh ? "可入住" : row.label)
                  : row.label === "Minimum lease" ? (zh ? "最短租期" : row.label)
                    : row.label === "Furnishing" ? (zh ? "家具配置" : row.label)
                      : row.label === "Nearest MRT" ? (zh ? "最近地铁" : row.label)
                        : row.label === "Walk to MRT" ? (zh ? "步行到地铁" : row.label)
                          : row.label === "Utilities" ? (zh ? "水电" : row.label)
                            : row.label === "Cooking" ? (zh ? "做饭" : row.label)
                              : row.label === "Pets" ? (zh ? "宠物" : row.label)
                                : row.label === "Listing route" ? (zh ? "房源渠道" : row.label)
                                  : row.label === "Deposit" ? (zh ? "押金" : row.label)
                                    : row.label === "Points to verify" ? (zh ? "待确认事项" : row.label) : row.label,
    value: (listing) => {
      const value = row.value(listing);
      if (!zh) return value;
      return value
        .replace(" / mo", " / 月")
        .replace("Exact fit", "完全匹配")
        .replace("Strong fit", "高度适合")
        .replace("Compromise", "存在取舍")
        .replace("Verify before deciding", "需要验证")
        .replace("Strong match", "高度匹配")
        .replace("Good match", "良好匹配")
        .replace("Possible match", "可能匹配")
        .replace("Not provided", "未提供")
        .replace("Included", "包含")
        .replace("Not marked included", "未标明包含")
        .replace("Allowed", "允许")
        .replace("Not marked allowed", "未标明允许")
        .replace("Pet-friendly", "可养宠物")
        .replace("Not marked pet-friendly", "未标明可养宠物")
        .replace("Direct owner", "房东直租")
        .replace("No agent fee listed", "未标明中介费")
        .replace("½-month agent fee", "半个月中介费")
        .replace("1-month agent fee", "一个月中介费")
        .replace("Master room", "主人房")
        .replace("Common room", "普通房")
        .replace("Studio", "单间公寓")
        .replace(" flagged", " 项待确认")
        .replace(/ month(s)?/g, " 个月")
        .replace(/ bed/g, " 间卧室")
        .replace(/ bath/g, " 间浴室");
    },
  }));

  return (
    <section className="comparison-view" aria-labelledby="comparison-heading">
      <header className="comparison-heading">
        <div>
          <button type="button" className="back-button" onClick={onBack}>
            {zh ? "← 返回匹配列表" : "← Back to shortlist"}
          </button>
          <p className="section-kicker">{zh ? "逐项对比" : "Point-by-point comparison"}</p>
          <h2 id="comparison-heading">{zh ? "比较证据，而不是形容词" : "Compare the evidence, not the adjectives"}</h2>
          <p>
            {zh ? "每个房源都按相同的数据字段排列。“未提供”会保留显示，不会被猜测。" : "The same supplied fields are aligned across each home. “Not provided” remains visible instead of being guessed."}
          </p>
        </div>
        <span className="comparison-count">{zh ? `已选择 ${listings.length} / 3` : `${listings.length} of 3 selected`}</span>
      </header>

      <div className="comparison-scroll">
        <table>
          <caption className="sr-only">
            {zh ? "已选房源的并排对比" : "Side-by-side comparison of selected rental listings"}
          </caption>
          <thead>
            <tr>
              <th scope="col">{zh ? "对比维度" : "Compare by"}</th>
              {listings.map((listing) => (
                <th scope="col" key={listing.id}>
                  <span className="comparison-id">{listing.id}</span>
                  <strong>{listing.title}</strong>
                  <button type="button" onClick={() => onRemove(listing.id)}>
                    {zh ? "移除" : "Remove"}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {localizedRows.map((row) => (
              <Fragment key={row.label}>
                {row.section && (
                  <tr className="comparison-section-row">
                    <th colSpan={listings.length + 1}>{row.section}</th>
                  </tr>
                )}
                <tr>
                  <th scope="row">{row.label}</th>
                  {listings.map((listing) => (
                    <td key={`${row.label}-${listing.id}`}>{row.value(listing)}</td>
                  ))}
                </tr>
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{zh ? "打开详情" : "Open details"}</th>
              {listings.map((listing) => (
                <td key={`open-${listing.id}`}>
                  <button type="button" onClick={() => onSelect(listing.id)}>
                    {zh ? "查看证据" : "Review evidence"}
                  </button>
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
