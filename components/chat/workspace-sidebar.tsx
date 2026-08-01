"use client";

import { useState } from "react";
import type { WorkspaceSession, WorkspaceUser } from "./types";
import { useLocale } from "./locale-context";

export type SidebarSection = "brief" | "results" | "compare";
export type SidebarHistory = WorkspaceSession;
export type SidebarSavedHome = {
  session: WorkspaceSession;
  listingId: string;
};

export function WorkspaceSidebar({
  constraintCount,
  resultCount,
  isLoading,
  onNewSearch,
  activeSection,
  onSectionChange,
  history,
  savedHomes,
  activeSessionId,
  user,
  onSelectHistory,
  onSelectSavedHome,
}: {
  constraintCount: number;
  resultCount: number;
  isLoading: boolean;
  onNewSearch: () => void;
  activeSection: SidebarSection;
  onSectionChange: (section: SidebarSection) => void;
  history: WorkspaceSession[];
  savedHomes: SidebarSavedHome[];
  activeSessionId?: string;
  user?: WorkspaceUser;
  onSelectHistory: (history: SidebarHistory) => void;
  onSelectSavedHome: (savedHome: SidebarSavedHome) => void;
}) {
  const { locale } = useLocale();
  const zh = locale === "zh";
  const [accountOpen, setAccountOpen] = useState(false);

  function sessionSubtitle(session: WorkspaceSession) {
    if (session.id === activeSessionId && session.status === "active") {
      return resultCount ? (zh ? `${resultCount} 个匹配` : `${resultCount} matches`) : (zh ? "进行中" : "In progress");
    }
    if (session.shortlist.length) return zh ? `${session.shortlist.length} 个匹配 · 历史搜索` : `${session.shortlist.length} matches · Previous search`;
    return zh ? "历史搜索" : "Previous search";
  }

  return (
    <aside className="workspace-sidebar" aria-label={zh ? "Homie 工作台导航" : "Homie workspace navigation"}>
      <div className="sidebar-brand">
        <span className="brand-mark" aria-hidden="true">H</span>
        <div>
          <p className="brand-name">Homie</p>
          <p className="sidebar-caption">{zh ? "租房工作台" : "Rental workspace"}</p>
        </div>
      </div>

      <button
        type="button"
        className="sidebar-new-search"
        onClick={onNewSearch}
        disabled={isLoading}
      >
        <span aria-hidden="true">＋</span>
        {zh ? "新建搜索" : "New search"}
      </button>

      <div className="sidebar-section">
        <p className="sidebar-section-label">{zh ? "工作台" : "Workspace"}</p>
        <button
          type="button"
          className={`sidebar-nav-item ${activeSection === "brief" ? "is-current" : ""}`}
          onClick={() => onSectionChange("brief")}
          aria-current={activeSection === "brief" ? "page" : undefined}
        >
          <span className="sidebar-nav-icon" aria-hidden="true">◌</span>
          <span>{zh ? "当前需求" : "Current brief"}</span>
          <span className="sidebar-count">{constraintCount}</span>
        </button>
        <button
          type="button"
          className={`sidebar-nav-item ${activeSection === "results" ? "is-current" : ""}`}
          onClick={() => onSectionChange("results")}
          aria-current={activeSection === "results" ? "page" : undefined}
        >
          <span className="sidebar-nav-icon" aria-hidden="true">⌕</span>
          <span>{zh ? "搜索结果" : "Search results"}</span>
          <span className="sidebar-count">{resultCount}</span>
        </button>
        <button
          type="button"
          className={`sidebar-nav-item ${activeSection === "compare" ? "is-current" : ""}`}
          onClick={() => onSectionChange("compare")}
          aria-current={activeSection === "compare" ? "page" : undefined}
        >
          <span className="sidebar-nav-icon" aria-hidden="true">◇</span>
          <span>{zh ? "对比房源" : "Compare"}</span>
        </button>
      </div>

      <div className="sidebar-scroll">
        <div className="sidebar-section sidebar-history">
          <p className="sidebar-section-label">{zh ? "最近搜索" : "Recent searches"}</p>
          {history.length ? history.slice(0, 8).map((session) => (
            <button
              key={session.id}
              type="button"
              className={`sidebar-history-item ${session.id === activeSessionId ? "is-selected" : ""}`}
              onClick={() => onSelectHistory(session)}
            >
              <strong>{session.title}</strong>
              <span>{sessionSubtitle(session)}</span>
            </button>
          )) : (
            <p className="sidebar-history-empty">
              {zh ? "完成一次询问后，历史记录会显示在这里。" : "Your saved searches will appear here after your first inquiry."}
            </p>
          )}
        </div>

        <div className="sidebar-section sidebar-saved-homes">
          <p className="sidebar-section-label">{zh ? "已选择房源" : "Saved homes"}</p>
          {savedHomes.length ? savedHomes.slice(0, 8).map(({ session, listingId }) => {
            const listing = session.shortlist.find((item) => item.id === listingId);
            if (!listing) return null;
            const isCompared = session.compareIds.includes(listing.id);
            const isSelected = session.selectedListingId === listing.id;
            return (
              <button
                key={`${session.id}:${listing.id}`}
                type="button"
                className="sidebar-saved-home"
                onClick={() => onSelectSavedHome({ session, listingId })}
                aria-label={zh ? `查看 ${listing.title} 的历史选择信息` : `View saved details for ${listing.title}`}
              >
                <span className="saved-home-marker" aria-hidden="true">{isCompared ? "◇" : "⌂"}</span>
                <span className="saved-home-copy">
                  <strong>{listing.title}</strong>
                  <span>{listing.area} · S${listing.monthlyRentSgd.toLocaleString()} / mo</span>
                  <small>{isCompared ? (zh ? "已加入对比" : "In compare") : isSelected ? (zh ? "当前选中" : "Selected") : (zh ? "历史选择" : "Saved choice")} · {session.title}</small>
                </span>
              </button>
            );
          }) : (
            <p className="sidebar-history-empty">
              {zh ? "选择房源或加入对比后，会显示在这里。" : "Homes you select or compare will appear here."}
            </p>
          )}
        </div>
      </div>

      <div className="sidebar-bottom">
        <button
          type="button"
          className={`sidebar-account ${accountOpen ? "is-open" : ""}`}
          onClick={() => setAccountOpen((current) => !current)}
          aria-expanded={accountOpen}
          aria-haspopup="menu"
        >
          <span className="account-avatar">{user?.name.slice(0, 1).toUpperCase() ?? "C"}</span>
          <span>
            <strong>{user?.name ?? "Chen Jian"}</strong>
            <small>{zh ? "个人工作台" : user?.workspaceName ?? "Personal workspace"}</small>
          </span>
          <span aria-hidden="true">···</span>
        </button>
        {accountOpen && (
          <div className="sidebar-account-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => setAccountOpen(false)}>
              {zh ? "个人资料" : "Profile"}
            </button>
            <button type="button" role="menuitem" onClick={() => setAccountOpen(false)}>
              {zh ? "偏好设置" : "Preferences"}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
