import type { ListingRecommendation, RelaxationOption } from "@/lib/agent/contracts";
import { useLocale } from "./locale-context";

export function TradeoffWorkshop({
  options,
  disabled,
  onChoose,
  onSelectListing,
}: {
  options: RelaxationOption[];
  disabled: boolean;
  onChoose: (option: RelaxationOption) => void;
  onSelectListing: (listing: ListingRecommendation) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";

  function optionLabel(option: RelaxationOption) {
    if (!zh) return option.label;
    if (option.field === "maxRent") return option.label.replace("Raise the budget to", "提高预算至");
    const labels: Record<string, string> = {
      areas: "考虑其他社区",
      propertyTypes: "考虑其他物业类型",
      listingType: "同时考虑房间和整套房",
      bedrooms: "放宽卧室数量",
      minSizeSqft: "接受更小的面积",
      leaseMonths: "接受更长的最短租期",
      moveInDate: "接受更晚的入住日期",
      cookingRequired: "放宽做饭要求",
      petFriendlyRequired: "放宽可养宠物要求",
      utilitiesRequired: "允许水电另行付费",
      mustHave: "将设施从必须条件改为偏好",
    };
    return labels[option.field] ?? option.label;
  }

  function costLabel(option: RelaxationOption) {
    if (zh) {
      return option.cost === "low" ? "低成本调整" : option.cost === "medium" ? "中等成本调整" : "高成本调整";
    }
    return `${option.cost} change cost`;
  }

  return (
    <section className="tradeoff-workshop" aria-labelledby="tradeoff-heading">
      <div className="tradeoff-intro">
        <span className="tradeoff-symbol" aria-hidden="true">↔</span>
        <div>
        <p className="section-kicker">{zh ? "条件取舍" : "Trade-off workshop"}</p>
        <h2 id="tradeoff-heading">{zh ? "没有完全匹配，也不是没有选择" : "No exact match is not a dead end"}</h2>
        <p>
            {zh ? "每次只调整一个条件，数量表示调整后可用的已提供房源。" : "Change one condition at a time. The count shows how many supplied listings become available under that adjustment."}
          </p>
        </div>
      </div>

      <div className="tradeoff-options">
        {options.map((option) => (
          <article
            key={`${option.field}-${option.label}`}
          >
            <button type="button" className="tradeoff-option-action" onClick={() => onChoose(option)} disabled={disabled}>
              <span>
                <strong>{optionLabel(option)}</strong>
                <small>
                  {costLabel(option)} · {option.addedCount > 0
                    ? (zh ? `增加 ${option.addedCount} 个选择` : `adds ${option.addedCount} options`)
                    : (zh ? `${option.availableCount} 个可用选择` : `${option.availableCount} available`)}
                </small>
                <small>{zh ? "只调整这一项条件" : option.explanation}</small>
              </span>
              <span className="available-count">
                {option.addedCount > 0 ? `+${option.addedCount}` : option.availableCount}
                <small>{zh ? "个选项" : "options"}</small>
              </span>
            </button>
            {option.recommendations.length > 0 && (
              <div className="tradeoff-preview" aria-label={zh ? "该调整下的房源预览" : "Listing previews for this adjustment"}>
                <span className="tradeoff-preview-label">{zh ? "调整后可看的房源" : "Homes unlocked by this change"}</span>
                {option.recommendations.slice(0, 3).map((listing) => (
                  <button type="button" className="tradeoff-preview-row" key={listing.id} onClick={() => onSelectListing(listing)} disabled={disabled}>
                    <span>
                      <strong>{listing.id}</strong>
                      <span>{listing.area} · {listing.title}</span>
                    </span>
                    <span>
                      <strong>S${listing.monthlyRentSgd.toLocaleString()}</strong>
                      <span>{listing.fitTier.replace("_", " ")}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
