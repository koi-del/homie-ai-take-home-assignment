import { LanguageSwitch, type Locale } from "./language-switch";

export function WorkspaceHeader({
  activeConstraintCount,
  resultCount,
  disabled,
  onReset,
  locale,
  onLocaleChange,
}: {
  activeConstraintCount: number;
  resultCount: number;
  disabled: boolean;
  onReset: () => void;
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
}) {
  return (
    <header className="workspace-header">
      <div className="brand-lockup">
        <span className="brand-mark" aria-hidden="true">H</span>
        <div>
          <p className="brand-name">Homie</p>
          <p className="brand-tagline">{locale === "zh" ? "找到适合你的选择，看清取舍。" : "Find the fit. See the trade-offs."}</p>
        </div>
      </div>

      <div className="workspace-status" aria-label="Workspace status">
        <span className="trust-status">
          <span className="trust-dot" aria-hidden="true" />
          {locale === "zh" ? "基于已提供的数据" : "Grounded on supplied data"}
        </span>
        <span className="status-separator" aria-hidden="true" />
        <span>{activeConstraintCount} {locale === "zh" ? "项条件" : `constraint${activeConstraintCount === 1 ? "" : "s"}`}</span>
        <span className="status-separator" aria-hidden="true" />
        <span>{resultCount} {locale === "zh" ? "个匹配" : `match${resultCount === 1 ? "" : "es"}`}</span>
        <LanguageSwitch locale={locale} onChange={onLocaleChange} />
        <button
          type="button"
          className="text-button"
          onClick={onReset}
          disabled={disabled || activeConstraintCount === 0}
        >
          {locale === "zh" ? "新搜索" : "New search"}
        </button>
      </div>
    </header>
  );
}
