"use client";

import {
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { MessageContent } from "./message-content";
import { starterPrompts } from "./starter-prompts";
import type { ChatUiMessage } from "./types";
import { useLocale } from "./locale-context";

const stateLabels: Record<string, string> = {
  maxRent: "budget",
  budgetFlexible: "budget flexibility",
  leaseMode: "lease mode",
  furnishingRequired: "furnishing",
  airconRequired: "air conditioning",
  areas: "location",
  destination: "destination",
  commuteLimitMinutes: "commute",
  listingType: "home type",
  roomType: "room type",
  propertyTypes: "property type",
  bedrooms: "bedrooms",
  minSizeSqft: "floor area",
  occupants: "household size",
  moveInDate: "move-in date",
  leaseMonths: "lease",
  cookingRequired: "cooking",
  petFriendlyRequired: "pet policy",
  utilitiesRequired: "utilities",
  mustHave: "must-haves",
  niceToHave: "preferences",
  conversation: "search brief",
};

export function ConversationRail({
  messages,
  input,
  isLoading,
  loadingPhase,
  error,
  retryMessage,
  inputRef,
  endRef,
  onInputChange,
  onSend,
  onCancel,
  onEditMessage,
}: {
  messages: ChatUiMessage[];
  input: string;
  isLoading: boolean;
  loadingPhase: string;
  error?: string;
  retryMessage?: string;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  endRef: RefObject<HTMLDivElement | null>;
  onInputChange: (value: string) => void;
  onSend: (value: string) => void;
  onCancel: () => void;
  onEditMessage: (message: ChatUiMessage) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const visibleStateLabels: Record<string, string> = zh
    ? {
        maxRent: "预算", budgetFlexible: "预算弹性", leaseMode: "租期模式", furnishingRequired: "家具配置", airconRequired: "空调",
        areas: "区域", destination: "目的地", commuteLimitMinutes: "通勤",
        listingType: "房屋类型", roomType: "房间类型", propertyTypes: "物业类型", bedrooms: "卧室数",
        minSizeSqft: "面积", occupants: "居住人数", moveInDate: "入住日期", leaseMonths: "租期",
        cookingRequired: "做饭", petFriendlyRequired: "宠物政策", utilitiesRequired: "水电",
        mustHave: "必须条件", niceToHave: "偏好", conversation: "搜索需求",
      }
    : stateLabels;

  function loadingLabel(value: string) {
    if (!zh) return value;
    if (value.startsWith("Understanding")) return "正在理解你的需求…";
    if (value.startsWith("Checking")) return "正在检查已提供的房源…";
    return "正在整理结果…";
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSend(input);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (input.trim()) onSend(input);
    }
  }

  return (
    <section className="conversation-rail" aria-label={zh ? "与 Homie 对话" : "Conversation with Homie"}>
      <div className="rail-heading">
        <p className="section-kicker">{zh ? "对话" : "Conversation"}</p>
        <h1>{zh ? "整理你的租房需求" : "Build your rental brief"}</h1>
      </div>

      <div className="conversation-scroll" aria-live={isLoading ? "off" : "polite"} aria-busy={isLoading}>
        {messages.map((message) => {
          const changedFields = [...new Set(
            message.stateChanges
              ?.filter((change) =>
                !["lastRecommendedListingIds", "selectedListingId"].includes(change.field)
              )
              .map((change) => visibleStateLabels[change.field] ?? change.field) ?? [],
          )];

          return (
            <article
              key={message.id}
              className={`message ${message.role === "user" ? "message-user" : "message-assistant"} ${message.streaming ? "message-streaming" : ""}`}
            >
              {message.role === "assistant" && (
                <span className="message-author">Homie</span>
              )}
              <div className="message-body">
                <MessageContent content={message.id === "welcome" && zh ? "你在寻找什么样的房子？" : message.content} />
                {message.streaming && (
                  <span className="streaming-cursor" aria-label="Homie is writing" />
                )}
              </div>
              {message.role === "user" && (
                <div className="message-user-tools">
                  <button
                    type="button"
                    onClick={() => onEditMessage(message)}
                    disabled={isLoading}
                    aria-label={zh ? "编辑消息" : "Edit message"}
                  >
                    {zh ? "编辑" : "Edit"}
                  </button>
                </div>
              )}
              {message.role === "assistant" && (changedFields.length > 0 || message.degraded) && (
                <div className="message-events">
                  {changedFields.length > 0 && (
                    <span>{zh ? `需求已更新：${changedFields.join("、")}` : `Brief updated: ${changedFields.join(", ")}`}</span>
                  )}
                  {message.degraded && (
                    <span className="degraded-label">{zh ? "备用回复" : "Fallback response"}</span>
                  )}
                </div>
              )}
            </article>
          );
        })}

        {isLoading && (
          <div className="loading-message" role="status">
            <span className="message-author">Homie</span>
            <p>{loadingLabel(loadingPhase)}</p>
            <span className="skeleton-line skeleton-long" />
            <span className="skeleton-line skeleton-short" />
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="composer">
        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            {retryMessage && (
              <button type="button" onClick={() => onSend(retryMessage)}>
                {zh ? "重试" : "Try again"}
              </button>
            )}
          </div>
        )}

        {messages.length === 1 && !input.trim() && (
          <div className="starter-list" aria-label={zh ? "快速开始" : "Quick starts"}>
            <p className="starter-heading">{zh ? "快速开始" : "Quick starts"}</p>
            {starterPrompts.map((prompt) => (
              <button
                key={prompt.label}
                type="button"
                onClick={() => onSend(zh ? prompt.zhText : prompt.text)}
                disabled={isLoading}
              >
                <strong>{zh ? prompt.zhLabel : prompt.label}</strong>
                <span>{zh ? prompt.zhHint : prompt.hint}</span>
              </button>
            ))}
          </div>
        )}

        <form onSubmit={submit} className="composer-form">
          <label htmlFor="rental-message" className="sr-only">
            {zh ? "描述你的租房需求" : "Describe your rental needs"}
          </label>
          <textarea
            ref={inputRef}
            id="rental-message"
            rows={2}
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            placeholder={zh ? "描述你的需求，或询问某个房源…" : "Describe your needs or ask about a listing…"}
          />
          {isLoading ? (
            <button type="button" onClick={onCancel} aria-label="Stop response">
              <span aria-hidden="true">■</span>
            </button>
          ) : (
            <button type="submit" disabled={!input.trim()} aria-label="Send message">
              <span aria-hidden="true">↑</span>
            </button>
          )}
        </form>
        <p className="composer-note">
          {zh ? "价格、可入住时间和合同条款请向广告方确认。" : "Verify price, availability, and terms with the advertiser."}
        </p>
      </div>
    </section>
  );
}
