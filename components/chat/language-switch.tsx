export type Locale = "en" | "zh";

export function LanguageSwitch({
  locale,
  onChange,
}: {
  locale: Locale;
  onChange: (locale: Locale) => void;
}) {
  return (
    <div className="language-switch" aria-label="Language">
      <button type="button" className={locale === "en" ? "is-active" : undefined} aria-pressed={locale === "en"} onClick={() => onChange("en")}>EN</button>
      <span aria-hidden="true">/</span>
      <button type="button" className={locale === "zh" ? "is-active" : undefined} aria-pressed={locale === "zh"} onClick={() => onChange("zh")}>中文</button>
    </div>
  );
}
