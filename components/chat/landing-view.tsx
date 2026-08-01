"use client";

import {
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { starterPrompts } from "./starter-prompts";
import { LanguageSwitch, type Locale } from "./language-switch";

export function LandingView({
  input,
  isLoading,
  inputRef,
  onInputChange,
  onSend,
  onCancel,
  locale,
  onLocaleChange,
}: {
  input: string;
  isLoading: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onInputChange: (value: string) => void;
  onSend: (value: string) => void;
  onCancel: () => void;
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
}) {
  const isChinese = locale === "zh";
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
    <section className="landing-view" aria-label="Start a Homie search">
      <header className="landing-header">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">H</span>
          <div>
            <p className="brand-name">Homie</p>
            <p className="brand-tagline">Find the fit. See the trade-offs.</p>
          </div>
        </div>
        <LanguageSwitch locale={locale} onChange={onLocaleChange} />
      </header>

      <div className="landing-content">
        <p className="landing-kicker">{isChinese ? "租房决策工作台" : "Rental decision desk"}</p>
        <h1>{isChinese ? "找到真正适合你的住处。" : "Find the right place for your life."}</h1>
        <p className="landing-prompt">{isChinese ? "你在寻找什么样的房子？" : "What are you looking for?"}</p>

        <form className="landing-composer" onSubmit={submit}>
          <label htmlFor="landing-rental-message" className="sr-only">
            Describe your rental needs
          </label>
          <textarea
            ref={inputRef}
            id="landing-rental-message"
            rows={2}
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            placeholder={isChinese ? "先说说你的需求，重要的条件都可以告诉我。" : "A rough idea is enough — tell me what matters."}
          />
          {isLoading ? (
            <button type="button" onClick={onCancel} aria-label="Stop response">
              <span aria-hidden="true">■</span>
            </button>
          ) : (
            <button type="submit" disabled={!input.trim()} aria-label="Start search">
              <span aria-hidden="true">↑</span>
            </button>
          )}
        </form>

        <div className="landing-starters" aria-label="Example searches">
          <p>{isChinese ? "从一个需求开始" : "Try a starting point"}</p>
          <div>
            {starterPrompts.map((prompt) => (
              <button
                key={prompt.label}
                type="button"
                onClick={() => onSend(prompt.text)}
                disabled={isLoading}
              >
                <strong>{prompt.label}</strong>
                <span>{prompt.hint}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <footer className="landing-footer">
        <span><span className="trust-dot" aria-hidden="true" /> Grounded on supplied listings</span>
        <span>{isChinese ? "价格、可入住时间和合同条款请向广告方确认。" : "Verify price, availability, and terms with the advertiser."}</span>
      </footer>
    </section>
  );
}
