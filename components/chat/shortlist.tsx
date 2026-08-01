import { Fragment } from "react";
import type { ListingRecommendation } from "@/lib/agent/contracts";
import { fitTierLabel, formatRent, listingTypeLabel } from "./listing-format";
import { useLocale } from "./locale-context";

export function Shortlist({
  listings,
  selectedId,
  compareIds,
  onSelect,
  onToggleCompare,
}: {
  listings: ListingRecommendation[];
  selectedId?: string;
  compareIds: string[];
  onSelect: (id: string) => void;
  onToggleCompare: (id: string) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const hasWholeUnit = listings.some((listing) => listing.listingType === "whole_unit");
  const hasMasterRoom = listings.some(
    (listing) => listing.listingType === "room" && listing.roomType === "master_room",
  );
  const showHomeTypeGroups = hasWholeUnit && hasMasterRoom;

  const homeTypeKey = (listing: ListingRecommendation) =>
    listing.listingType === "whole_unit" ? "whole_unit" :
      listing.roomType === "master_room" ? "master_room" : "room";
  const homeTypeLabel = (key: string) => {
    if (key === "whole_unit") return zh ? "整套房" : "Whole unit";
    if (key === "master_room") return zh ? "主人房" : "Master room";
    return zh ? "房间" : "Room";
  };
  const homeTypeDescription = (key: string) => {
    if (key === "whole_unit") return zh ? "独立整套空间" : "Private whole-home space";
    if (key === "master_room") return zh ? "房间方案，共享空间以房源为准" : "Room option; shared spaces depend on the listing";
    return zh ? "共享房间方案" : "Shared-room option";
  };

  return (
    <aside className="shortlist" aria-labelledby="shortlist-heading">
      <div className="shortlist-heading">
        <div>
          <p className="section-kicker">{zh ? "匹配列表" : "Shortlist"}</p>
          <h2 id="shortlist-heading">{zh ? `${listings.length} 个数据匹配` : `${listings.length} data-backed matches`}</h2>
        </div>
        <span>{zh ? "按匹配度排序" : "Ranked fit"}</span>
      </div>
      {showHomeTypeGroups && (
        <div className="shortlist-compare-note">
          <strong>{zh ? "两种户型路径" : "Two home-type paths"}</strong>
          <span>
            {zh
              ? "下面分别展示整套房和主人房，点击房源即可查看价格、空间和合同信息。"
              : "Whole-unit and master-room options are shown separately; select a home to review its price, space and terms."}
          </span>
        </div>
      )}

      <div className="shortlist-items">
        {listings.map((listing, index) => {
          const isSelected = listing.id === selectedId;
          const isCompared = compareIds.includes(listing.id);
          const compareDisabled = !isCompared && compareIds.length >= 3;
          const typeKey = homeTypeKey(listing);
          const previousTypeKey = index > 0 ? homeTypeKey(listings[index - 1]) : undefined;
          const showGroupHeading = showHomeTypeGroups && typeKey !== previousTypeKey;
          const groupListings = listings.filter((candidate) => homeTypeKey(candidate) === typeKey);
          const lowestRent = Math.min(...groupListings.map((candidate) => candidate.monthlyRentSgd));

          return (
            <Fragment key={listing.id}>
              {showGroupHeading && (
                <div className="shortlist-group-heading">
                  <div>
                    <strong>{homeTypeLabel(typeKey)}</strong>
                    <span>{homeTypeDescription(typeKey)}</span>
                  </div>
                  <small>{zh ? `低至 ${formatRent(lowestRent)} / 月` : `From ${formatRent(lowestRent)} / mo`}</small>
                </div>
              )}
              <article
                className={`shortlist-row ${isSelected ? "is-selected" : ""}`}
              >
                <button
                  type="button"
                  className="shortlist-select"
                  onClick={() => onSelect(listing.id)}
                  aria-pressed={isSelected}
                >
                  <span className="rank-number">{String(index + 1).padStart(2, "0")}</span>
                  <span className="shortlist-copy">
                    <strong>{listing.title}</strong>
                    <span>{listing.area} · {listingTypeLabel(listing, locale)}</span>
                    <span className="shortlist-rent">{formatRent(listing.monthlyRentSgd)} / mo</span>
                  </span>
                  <span className="shortlist-score">
                    <strong>{listing.matchScore}</strong>
                    <span>{listing.comparisonOnly
                      ? (zh ? "对比参考" : "Compare only")
                      : fitTierLabel(listing.fitTier, locale)}</span>
                  </span>
                </button>

                <label className={`compare-check ${compareDisabled ? "is-disabled" : ""}`}>
                  <input
                    type="checkbox"
                    checked={isCompared}
                    disabled={compareDisabled}
                    onChange={() => onToggleCompare(listing.id)}
                  />
                  <span>{isCompared ? (zh ? "已加入对比" : "Added to compare") : (zh ? "加入对比" : "Add to compare")}</span>
                </label>
              </article>
            </Fragment>
          );
        })}
      </div>
    </aside>
  );
}
