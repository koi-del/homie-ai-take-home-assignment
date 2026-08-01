import { useId } from "react";
import type { ConversationState } from "@/lib/agent/contracts";
import type { Locale } from "./language-switch";
import { useLocale } from "./locale-context";

type BriefItem = {
  key: string;
  label: string;
  value: string;
  kind: "requirement" | "preference";
  removeMessage: string;
};

function briefItems(state: ConversationState | undefined, locale: Locale): BriefItem[] {
  if (!state) return [];
  const zh = locale === "zh";

  const items: BriefItem[] = [];
  const push = (
    key: string,
    label: string,
    value: string | undefined,
    removeMessage: string,
    kind: BriefItem["kind"] = "requirement",
  ) => {
    if (value) items.push({ key, label, value, removeMessage, kind });
  };

  push(
    "budget",
    zh ? "预算" : "Budget",
    state.maxRent ? `≤ S$${state.maxRent.toLocaleString("en-SG")} / ${zh ? "月" : "month"}` : undefined,
    zh ? "移除搜索中的预算限制。" : "Remove my budget limit from the search.",
  );
  push(
    "areas",
    zh ? "区域" : "Area",
    state.areas.length ? state.areas.join(", ") : undefined,
    zh ? "移除搜索中的偏好区域。" : "Remove my preferred areas from the search.",
  );
  push(
    "destination",
    zh ? "附近" : "Near",
    state.destination
      ? `${state.destination}${state.commuteLimitMinutes ? ` · ${zh ? `${state.commuteLimitMinutes} 分钟内` : `within ${state.commuteLimitMinutes} min`}` : ""}`
      : undefined,
    zh ? "移除搜索中的目的地和通勤限制。" : "Remove my destination and commute limit from the search.",
  );

  const homeType = state.roomType === "master_room"
    ? (zh ? "主人房" : "Master room")
    : state.roomType === "common_room"
      ? (zh ? "普通房" : "Common room")
      : state.listingType === "whole_unit"
        ? (zh ? "整套房" : "Whole unit")
        : state.listingType === "room"
          ? (zh ? "任意房间" : "Any room")
          : undefined;
  push("home-type", zh ? "房屋" : "Home", homeType, zh ? "移除房屋和房间类型要求。" : "Remove my home and room type requirements.");
  push(
    "property",
    zh ? "物业" : "Property",
    state.propertyTypes.length ? state.propertyTypes.join(", ") : undefined,
    zh ? "移除物业类型要求。" : "Remove my property type requirements.",
  );
  push(
    "space",
    zh ? "空间" : "Space",
    [
      state.bedrooms !== undefined ? `${state.bedrooms}${zh ? " 间卧室" : " bed"}` : undefined,
      state.minSizeSqft ? `${state.minSizeSqft}+ ${zh ? "平方英尺" : "sqft"}` : undefined,
      state.occupants ? `${state.occupants}${zh ? " 人" : " people"}` : undefined,
    ].filter(Boolean).join(" · ") || undefined,
    zh ? "移除卧室、面积和居住人数要求。" : "Remove my bedroom, floor area, and household size requirements.",
  );
  push(
    "timing",
    zh ? "时间" : "Timing",
    [
      state.moveInDate ? `${zh ? "入住日期 " : "Move by "}${state.moveInDate}` : undefined,
      state.leaseMonths ? `${state.leaseMonths}${zh ? " 个月租期" : "-month lease"}` : undefined,
    ].filter(Boolean).join(" · ") || undefined,
    zh ? "移除入住日期和租期要求。" : "Remove my move-in date and lease length requirements.",
  );
  push(
    "lifestyle",
    zh ? "生活" : "Lifestyle",
    [
      state.cookingRequired ? (zh ? "允许做饭" : "Cooking allowed") : undefined,
      state.petFriendlyRequired ? (zh ? "可养宠物" : "Pet-friendly") : undefined,
      state.utilitiesRequired ? (zh ? "包含水电" : "Utilities included") : undefined,
    ].filter(Boolean).join(" · ") || undefined,
    zh ? "移除做饭、宠物和水电要求。" : "Remove my cooking, pet, and utilities requirements.",
  );

  state.mustHave.forEach((value, index) => {
    items.push({
      key: `must-${index}-${value}`,
      label: zh ? "必须" : "Must have",
      value,
      kind: "requirement",
      removeMessage: zh ? `移除必须条件“${value}”。` : `Remove "${value}" from my must-have requirements.`,
    });
  });
  state.niceToHave.forEach((value, index) => {
    items.push({
      key: `nice-${index}-${value}`,
      label: zh ? "偏好" : "Preference",
      value,
      kind: "preference",
      removeMessage: zh ? `移除偏好“${value}”。` : `Remove "${value}" from my preferences.`,
    });
  });

  return items;
}

export function activeConstraintCount(state?: ConversationState): number {
  return briefItems(state, "en").length;
}

export function LivingBrief({
  state,
  disabled,
  onRemove,
}: {
  state?: ConversationState;
  disabled: boolean;
  onRemove: (message: string) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const items = briefItems(state, locale);
  const headingId = useId();

  return (
    <section className="living-brief" aria-labelledby={headingId}>
      <div className="brief-heading">
        <div>
        <p className="section-kicker">{zh ? "当前需求" : "Living brief"}</p>
          <h2 id={headingId}>
            {items.length ? (zh ? `${items.length} 项有效条件` : `${items.length} active constraints`) : (zh ? "还没有记录条件" : "No constraints captured yet")}
          </h2>
        </div>
        <p>{zh ? "对话中实时更新" : "Updates as you talk"}</p>
      </div>

      {items.length ? (
        <div className="brief-chip-list">
          {items.map((item) => (
            <span
              key={item.key}
              className={`brief-chip ${item.kind === "preference" ? "is-preference" : ""}`}
            >
              <span>
                <strong>{item.label}</strong>
                {item.value}
              </span>
              <button
                type="button"
                onClick={() => onRemove(item.removeMessage)}
                disabled={disabled}
                aria-label={zh ? `移除${item.label}：${item.value}` : `Remove ${item.label}: ${item.value}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="brief-empty">
          {zh ? "告诉 Homie 你的预算、地点、时间或生活偏好。系统只会使用你明确说出的条件。" : "Tell Homie your budget, location, timing, or lifestyle needs. Only stated constraints will be used."}
        </p>
      )}
    </section>
  );
}
