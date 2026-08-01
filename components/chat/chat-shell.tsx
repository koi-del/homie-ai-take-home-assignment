"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import type {
  ConversationState,
  ListingRecommendation,
  RelaxationOption,
} from "@/lib/agent/contracts";
import { ConversationRail } from "./conversation-rail";
import { EvidenceSheet, type EvidenceView } from "./evidence-sheet";
import { LandingView } from "./landing-view";
import type { Locale } from "./language-switch";
import { LocaleProvider } from "./locale-context";
import { activeConstraintCount, LivingBrief } from "./living-brief";
import {
  clampSplitPaneWidth,
  getSplitPaneBounds,
  type SplitPaneBounds,
} from "./split-pane";
import type {
  ChatApiError,
  ChatApiResult,
  ChatStreamEvent,
  ChatUiMessage,
} from "./types";
import { WorkspaceHeader } from "./workspace-header";
import {
  WorkspaceSidebar,
  type SidebarHistory,
  type SidebarSavedHome,
  type SidebarSection,
} from "./workspace-sidebar";
import type { WorkspaceSession, WorkspaceSnapshot, WorkspaceUser } from "./types";

/*
THESIS: Homie is an evidence desk, not a chat transcript with cards attached.
OWN-WORLD: Conversation changes the brief; the brief filters data; the evidence sheet exposes fit and uncertainty.
STORY: Start with intent, watch constraints settle, review ranked homes, then compare only the finalists.
FIRST VIEWPORT: A narrow conversation rail faces a broad, quiet workspace whose empty state explains Brief → Match → Verify.
FORM: Full decision workspace, grounded concept position 4; progressive evidence sheets use seed 1e16d761. A is the primary architecture, while C appears as an intentional 2–3-home comparison mode.
*/

const welcomeMessage: ChatUiMessage = {
  id: "welcome",
  role: "assistant",
  content: "What kind of place are you looking for?",
};

function adjustmentMessage(option: RelaxationOption): string {
  const label = option.label.replace(/^./, (letter) => letter.toLowerCase());
  return `Okay, ${label}. Please update my search and show me the best options.`;
}

type MobileView = "chat" | "results" | "brief";
const SPLIT_PANE_STORAGE_KEY = "homie:conversation-pane-width";
const SIDEBAR_WIDTH = 240;

function getWorkspaceDefaultSplitWidth(bounds: SplitPaneBounds): number {
  return clampSplitPaneWidth(Math.round(bounds.total * 0.38), bounds);
}

function parseStreamFrame(frame: string): ChatStreamEvent | undefined {
  const dataLine = frame
    .split(/\r?\n/)
    .find((line) => line.startsWith("data:"));
  if (!dataLine) return undefined;

  try {
    return JSON.parse(dataLine.slice("data:".length).trim()) as ChatStreamEvent;
  } catch {
    throw new Error("Homie returned an invalid streaming response. Please try again.");
  }
}

export function ChatShell() {
  const [input, setInput] = useState("");
  const [locale, setLocale] = useState<Locale>("en");
  const [messages, setMessages] = useState<ChatUiMessage[]>([welcomeMessage]);
  const [conversationState, setConversationState] = useState<ConversationState>();
  const [shortlist, setShortlist] = useState<ListingRecommendation[]>([]);
  const [selectedListingId, setSelectedListingId] = useState<string>();
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [evidenceView, setEvidenceView] = useState<EvidenceView>("details");
  const [relaxationOptions, setRelaxationOptions] = useState<RelaxationOption[]>([]);
  const [mobileView, setMobileView] = useState<MobileView>("chat");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingPhase, setLoadingPhase] = useState("Understanding your brief…");
  const [error, setError] = useState<string>();
  const [retryMessage, setRetryMessage] = useState<string>();
  const [workspaceUser, setWorkspaceUser] = useState<WorkspaceUser>();
  const [savedSessions, setSavedSessions] = useState<WorkspaceSession[]>([]);
  const [workspaceHydrated, setWorkspaceHydrated] = useState(false);
  const [conversationWidth, setConversationWidth] = useState<number>();
  const [splitBounds, setSplitBounds] = useState<SplitPaneBounds>({
    min: 320,
    max: 680,
    total: 1280,
  });
  const [isResizing, setIsResizing] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const conversationWidthRef = useRef<number | undefined>(undefined);
  const isResizingRef = useRef(false);
  const requestAbortRef = useRef<AbortController | undefined>(undefined);
  const sessionIdRef = useRef<string | undefined>(undefined);
  const workspaceHydratedRef = useRef(false);
  const saveTimerRef = useRef<number | undefined>(undefined);

  const selectedListing =
    shortlist.find((listing) => listing.id === selectedListingId) ?? shortlist[0];
  const constraintCount = activeConstraintCount(conversationState);
  const savedHomes: SidebarSavedHome[] = savedSessions.flatMap((session) => {
    const ids = new Set([
      ...(session.selectedListingId ? [session.selectedListingId] : []),
      ...session.compareIds,
    ]);
    return [...ids]
      .filter((listingId) => session.shortlist.some((listing) => listing.id === listingId))
      .map((listingId) => ({ session, listingId }));
  });

  function restoreSession(session: WorkspaceSession) {
    requestAbortRef.current?.abort();
    sessionIdRef.current = session.id;
    const restoredShortlist = session.selectedListingId
      ? [
          ...session.shortlist.filter((listing) => listing.id === session.selectedListingId),
          ...session.shortlist.filter((listing) => listing.id !== session.selectedListingId),
        ]
      : session.shortlist;
    setMessages([
      welcomeMessage,
      ...session.messages.filter((message) => message.id !== "welcome"),
    ]);
    setConversationState(session.state);
    setShortlist(restoredShortlist);
    setSelectedListingId(session.selectedListingId ?? restoredShortlist[0]?.id);
    const restoredCompareIds = session.compareIds.filter((id) => restoredShortlist.some((listing) => listing.id === id));
    setCompareIds(restoredCompareIds);
    setEvidenceView(restoredCompareIds.length >= 2 ? "compare" : "details");
    setRelaxationOptions([]);
    setError(undefined);
    setRetryMessage(undefined);
    setMobileView(restoredShortlist.length ? "results" : "chat");
    setLocale(session.locale);
  }

  function persistCurrentWorkspace(force = false) {
    if (!workspaceHydrated || !workspaceHydratedRef.current || (!force && isLoading)) return;
    const firstUserMessage = messages.find((message) => message.role === "user");
    if (!firstUserMessage) return;

    const sessionId = sessionIdRef.current ?? crypto.randomUUID();
    sessionIdRef.current = sessionId;
    const title = firstUserMessage.content.length > 58
      ? `${firstUserMessage.content.slice(0, 58).trim()}…`
      : firstUserMessage.content;
    const sessionMessages = messages
      .filter((message) => message.id !== "welcome" && !message.streaming && message.content.trim())
      .map(({ streaming: _streaming, ...message }) => message);

    void fetch("/api/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        sessionId,
        title,
        status: "active",
        messages: sessionMessages,
        state: conversationState,
        shortlist,
        selectedListingId,
        compareIds,
        locale,
      }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("workspace save failed");
        return response.json() as Promise<WorkspaceSnapshot>;
      })
      .then((snapshot) => {
        setWorkspaceUser(snapshot.user);
        setSavedSessions(snapshot.sessions);
      })
      .catch(() => {
        // The current interaction should not be blocked by persistence errors.
      });
  }

  useEffect(() => {
    let cancelled = false;

    void fetch("/api/workspace", { headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error("workspace load failed");
        return response.json() as Promise<WorkspaceSnapshot>;
      })
      .then((snapshot) => {
        if (cancelled) return;
        setWorkspaceUser(snapshot.user);
        setSavedSessions(snapshot.sessions);
        setLocale(snapshot.user.locale);
        const latest = snapshot.sessions[0];
        if (latest?.messages.some((message) => message.role === "user")) {
          restoreSession(latest);
        }
      })
      .catch(() => {
        // Persistence is additive; the agent remains usable if local storage is unavailable.
      })
      .finally(() => {
        if (!cancelled) {
          workspaceHydratedRef.current = true;
          setWorkspaceHydrated(true);
        }
      });

    return () => {
      cancelled = true;
      if (saveTimerRef.current !== undefined) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!workspaceHydrated || !workspaceHydratedRef.current || isLoading) return;
    const firstUserMessage = messages.find((message) => message.role === "user");
    if (!firstUserMessage) return;

    if (saveTimerRef.current !== undefined) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => persistCurrentWorkspace(), 180);

    return () => {
      if (saveTimerRef.current !== undefined) window.clearTimeout(saveTimerRef.current);
    };
  }, [workspaceHydrated, isLoading, messages, conversationState, shortlist, selectedListingId, compareIds, locale]);

  useEffect(() => {
    endRef.current?.scrollIntoView({
      behavior: isLoading ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, isLoading]);

  useEffect(() => {
    let initialized = false;

    function synchronizeSplitPane() {
      const layoutWidth = workspaceRef.current?.getBoundingClientRect().width ?? window.innerWidth;
      const total = Math.max(layoutWidth - SIDEBAR_WIDTH, 720);
      const nextBounds = getSplitPaneBounds(total);
      setSplitBounds(nextBounds);

      let candidate = conversationWidthRef.current;
      if (!initialized) {
        const saved = Number.parseFloat(
          window.localStorage.getItem(SPLIT_PANE_STORAGE_KEY) ?? "",
        );
        candidate = Number.isFinite(saved)
          ? saved
          : getWorkspaceDefaultSplitWidth(nextBounds);
      }

      const nextWidth = clampSplitPaneWidth(
        candidate ?? getWorkspaceDefaultSplitWidth(nextBounds),
        nextBounds,
      );
      conversationWidthRef.current = nextWidth;
      setConversationWidth(nextWidth);
      initialized = true;
    }

    synchronizeSplitPane();
    window.addEventListener("resize", synchronizeSplitPane);
    return () => window.removeEventListener("resize", synchronizeSplitPane);
  }, []);

  function updateConversationWidth(clientX: number) {
    const layout = workspaceRef.current;
    if (!layout) return;

    const candidate = clientX - layout.getBoundingClientRect().left - SIDEBAR_WIDTH;
    const nextWidth = clampSplitPaneWidth(candidate, splitBounds);
    conversationWidthRef.current = nextWidth;
    setConversationWidth(nextWidth);
  }

  function persistConversationWidth() {
    const width = conversationWidthRef.current;
    if (width !== undefined) {
      window.localStorage.setItem(SPLIT_PANE_STORAGE_KEY, String(width));
    }
  }

  function handleSeparatorPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (window.innerWidth <= 900) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    isResizingRef.current = true;
    setIsResizing(true);
    updateConversationWidth(event.clientX);
  }

  function handleSeparatorPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!isResizingRef.current) return;
    updateConversationWidth(event.clientX);
  }

  function finishSeparatorResize(event: PointerEvent<HTMLDivElement>) {
    if (!isResizingRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    isResizingRef.current = false;
    setIsResizing(false);
    persistConversationWidth();
  }

  function handleSeparatorKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current =
      conversationWidthRef.current ?? getWorkspaceDefaultSplitWidth(splitBounds);
    const step = event.shiftKey ? 48 : 16;
    let nextWidth: number | undefined;

    if (event.key === "ArrowLeft") nextWidth = current - step;
    if (event.key === "ArrowRight") nextWidth = current + step;
    if (event.key === "Home") nextWidth = splitBounds.min;
    if (event.key === "End") nextWidth = splitBounds.max;
    if (nextWidth === undefined) return;

    event.preventDefault();
    const clamped = clampSplitPaneWidth(nextWidth, splitBounds);
    conversationWidthRef.current = clamped;
    setConversationWidth(clamped);
    window.localStorage.setItem(SPLIT_PANE_STORAGE_KEY, String(clamped));
  }

  function resetSeparatorWidth() {
    const nextWidth = getWorkspaceDefaultSplitWidth(splitBounds);
    conversationWidthRef.current = nextWidth;
    setConversationWidth(nextWidth);
    window.localStorage.removeItem(SPLIT_PANE_STORAGE_KEY);
  }

  function editMessage(message: ChatUiMessage) {
    if (isLoading || message.role !== "user") return;

    const messageIndex = messages.findIndex((item) => item.id === message.id);
    if (messageIndex < 0) return;

    const stateBeforeMessage = [...messages.slice(0, messageIndex)]
      .reverse()
      .find((item) => item.role === "assistant" && item.state)?.state;

    setMessages((current) => current.slice(0, messageIndex));
    setConversationState(stateBeforeMessage);
    setShortlist([]);
    setSelectedListingId(undefined);
    setCompareIds([]);
    setEvidenceView("details");
    setRelaxationOptions([]);
    setInput(message.content);
    setError(undefined);
    setRetryMessage(undefined);
    setMobileView("chat");
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function applyResult(payload: ChatApiResult) {
    setConversationState(payload.state);
    setRelaxationOptions(payload.relaxationOptions);

    if (payload.mode === "reset") {
      setShortlist([]);
      setSelectedListingId(undefined);
      setCompareIds([]);
      setEvidenceView("details");
      setMobileView("chat");
      return;
    }

    if (payload.mode === "listing_followup" && payload.recommendations.length) {
      const updated = payload.recommendations[0];
      setShortlist((current) => {
        // A follow-up changes the user's active focus. Keep all candidates,
        // but pin the listing that answered this question first.
        return [updated, ...current.filter((listing) => listing.id !== updated.id)];
      });
      setSelectedListingId(updated.id);
      setEvidenceView("details");
      setMobileView("results");
      return;
    }

    if (payload.mode === "recommendations" && payload.recommendations.length) {
      const nextIds = new Set(payload.recommendations.map((listing) => listing.id));
      setShortlist(payload.recommendations);
      setSelectedListingId(payload.recommendations[0].id);
      setCompareIds((current) => current.filter((id) => nextIds.has(id)));
      setEvidenceView("details");
      setMobileView("results");
      return;
    }

    if (payload.mode === "tradeoff") {
      const nextIds = new Set(payload.tradeoffRecommendations.map((listing) => listing.id));
      setShortlist(payload.tradeoffRecommendations);
      setSelectedListingId(payload.tradeoffRecommendations[0]?.id);
      setCompareIds((current) => current.filter((id) => nextIds.has(id)));
      setEvidenceView("details");
      setMobileView("results");
      return;
    }

    const briefChanged = payload.stateChanges.some(
      (change) =>
        !["lastRecommendedListingIds", "selectedListingId"].includes(change.field),
    );
    if (briefChanged) {
      setShortlist([]);
      setSelectedListingId(undefined);
      setCompareIds([]);
      setEvidenceView("details");
    }
  }

  async function sendMessage(contentInput: string) {
    const content = contentInput.trim();
    if (!content || isLoading) return;

    const history = messages
      .filter((message) => message.id !== "welcome")
      .slice(-12)
      .map(({ id, role, content: messageContent }) => ({
        id,
        role,
        content: messageContent,
      }));
    const userMessage: ChatUiMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content,
    };
    const assistantMessageId = crypto.randomUUID();
    const controller = new AbortController();

    setMessages((current) => [
      ...current,
      userMessage,
      {
        id: assistantMessageId,
        role: "assistant",
        content: "",
        streaming: true,
      },
    ]);
    setInput("");
    setError(undefined);
    setRetryMessage(undefined);
    setLoadingPhase("Understanding your brief…");
    setIsLoading(true);
    requestAbortRef.current = controller;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          Accept: "text/event-stream",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: content,
          history,
          state: conversationState,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const payload = await response.json() as ChatApiError;
        throw new Error(
          payload.error?.message ??
            "Homie could not complete that request. Please try again.",
        );
      }

      if (!response.body) {
        throw new Error("Homie did not open a streaming response. Please try again.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completedResult: ChatApiResult | undefined;

      const handleEvent = (event: ChatStreamEvent) => {
        if (event.type === "status") {
          setLoadingPhase(event.label);
          return;
        }

        if (event.type === "delta") {
          setMessages((current) => current.map((message) =>
            message.id === assistantMessageId
              ? { ...message, content: message.content + event.delta }
              : message,
          ));
          return;
        }

        if (event.type === "error") {
          throw new Error(event.error.message);
        }

        completedResult = event.result;
        applyResult(event.result);
        setMessages((current) => current.map((message) =>
          message.id === assistantMessageId
            ? {
                ...message,
                content: event.result.assistantMessage,
                streaming: false,
                mode: event.result.mode,
                stateChanges: event.result.stateChanges,
                degraded: event.result.degraded,
                state: event.result.state,
              }
            : message,
        ));
      };

      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? "";
        frames.forEach((frame) => {
          const event = parseStreamFrame(frame);
          if (event) handleEvent(event);
        });
        if (done) break;
      }

      if (buffer.trim()) {
        const event = parseStreamFrame(buffer);
        if (event) handleEvent(event);
      }

      if (!completedResult) {
        throw new Error("Homie ended the response before it was complete. Please try again.");
      }
    } catch (requestError) {
      const aborted = controller.signal.aborted;
      setMessages((current) => current.flatMap((message) => {
        if (message.id !== assistantMessageId) return [message];
        if (aborted || !message.content) return [];
        return [{ ...message, streaming: false, degraded: true }];
      }));
      if (aborted) return;
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Homie could not complete that request. Please try again.",
      );
      setRetryMessage(content);
    } finally {
      if (requestAbortRef.current === controller) {
        requestAbortRef.current = undefined;
      }
      setIsLoading(false);
      setLoadingPhase("Understanding your brief…");
    }
  }

  function cancelRequest() {
    requestAbortRef.current?.abort();
  }

  function startNewSearch() {
    if (isLoading) return;
    requestAbortRef.current?.abort();
    if (saveTimerRef.current !== undefined) window.clearTimeout(saveTimerRef.current);
    persistCurrentWorkspace(true);
    setMessages([welcomeMessage]);
    sessionIdRef.current = undefined;
    setInput("");
    setConversationState(undefined);
    setShortlist([]);
    setSelectedListingId(undefined);
    setCompareIds([]);
    setEvidenceView("details");
    setRelaxationOptions([]);
    setError(undefined);
    setRetryMessage(undefined);
    setMobileView("chat");
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function askAboutListing(listing: ListingRecommendation) {
    setInput(`Tell me more about ${listing.id}. What should I verify before viewing?`);
    setMobileView("chat");
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function toggleCompare(id: string) {
    setCompareIds((current) => {
      if (current.includes(id)) {
        const next = current.filter((value) => value !== id);
        if (next.length < 2) setEvidenceView("details");
        return next;
      }
      if (current.length >= 3) return current;
      return [...current, id];
    });
  }

  function selectListing(id: string) {
    setSelectedListingId(id);
    setEvidenceView("details");
  }

  function selectTradeoffListing(listing: ListingRecommendation) {
    setShortlist((current) => current.some((item) => item.id === listing.id)
      ? current
      : [listing, ...current]);
    setSelectedListingId(listing.id);
    setEvidenceView("details");
    setMobileView("results");
  }

  function handleSidebarSection(section: SidebarSection) {
    if (section === "brief") {
      setMobileView("chat");
      setEvidenceView("details");
      requestAnimationFrame(() => inputRef.current?.focus());
      return;
    }

    if (section === "results") {
      setMobileView("results");
      setEvidenceView("details");
      return;
    }

    setMobileView("results");
    setEvidenceView(compareIds.length >= 2 ? "compare" : "details");
  }

  function handleSidebarHistory(session: SidebarHistory) {
    restoreSession(session);
    setInput("");
  }

  function handleSidebarSavedHome(savedHome: SidebarSavedHome) {
    restoreSession(savedHome.session);
    setSelectedListingId(savedHome.listingId);
    setInput("");
    setMobileView("results");
    setEvidenceView(savedHome.session.compareIds.length >= 2 ? "compare" : "details");
  }

  const hasActiveSearch = messages.some((message) => message.role === "user");
  const activeSidebarSection: SidebarSection = evidenceView === "compare"
    ? "compare"
    : mobileView === "results"
      ? "results"
      : "brief";

  if (!hasActiveSearch) {
    return (
      <LocaleProvider locale={locale} setLocale={setLocale}>
        <main className="app-shell landing-shell" data-locale={locale}>
          <LandingView
            input={input}
            isLoading={isLoading}
            inputRef={inputRef}
            onInputChange={setInput}
            onSend={(value) => void sendMessage(value)}
            onCancel={cancelRequest}
            locale={locale}
            onLocaleChange={setLocale}
          />
        </main>
      </LocaleProvider>
    );
  }

  return (
    <LocaleProvider locale={locale} setLocale={setLocale}>
      <main className="app-shell active-shell" data-locale={locale}>
      <WorkspaceHeader
        activeConstraintCount={constraintCount}
        resultCount={shortlist.length}
        disabled={isLoading}
        onReset={startNewSearch}
        locale={locale}
        onLocaleChange={setLocale}
      />

      <nav className="mobile-tabs" aria-label={locale === "zh" ? "工作台视图" : "Workspace views"}>
        {([
          ["chat", locale === "zh" ? "对话" : "Chat"],
          ["results", locale === "zh" ? `结果${shortlist.length ? ` ${shortlist.length}` : ""}` : `Results${shortlist.length ? ` ${shortlist.length}` : ""}`],
          ["brief", locale === "zh" ? `需求${constraintCount ? ` ${constraintCount}` : ""}` : `Brief${constraintCount ? ` ${constraintCount}` : ""}`],
        ] as Array<[MobileView, string]>).map(([view, label]) => (
          <button
            key={view}
            type="button"
            onClick={() => setMobileView(view)}
            aria-current={mobileView === view ? "page" : undefined}
          >
            {label}
          </button>
        ))}
      </nav>

      <div
        ref={workspaceRef}
        className={`workspace-layout active-workspace-layout ${isResizing ? "is-resizing" : ""}`}
        style={conversationWidth
          ? ({
              "--conversation-width": `${conversationWidth}px`,
            } as CSSProperties)
          : undefined}
      >
        <WorkspaceSidebar
          constraintCount={constraintCount}
          resultCount={shortlist.length}
          isLoading={isLoading}
          onNewSearch={startNewSearch}
          activeSection={activeSidebarSection}
          onSectionChange={handleSidebarSection}
          history={savedSessions}
          savedHomes={savedHomes}
          activeSessionId={sessionIdRef.current}
          user={workspaceUser}
          onSelectHistory={handleSidebarHistory}
          onSelectSavedHome={handleSidebarSavedHome}
        />

        <div className={`workspace-panel conversation-panel ${mobileView === "chat" ? "is-mobile-active" : ""}`}>
          <ConversationRail
            messages={messages}
            input={input}
            isLoading={isLoading}
            loadingPhase={loadingPhase}
            error={error}
            retryMessage={retryMessage}
            inputRef={inputRef}
            endRef={endRef}
            onInputChange={setInput}
            onSend={(value) => void sendMessage(value)}
            onCancel={cancelRequest}
            onEditMessage={editMessage}
          />
        </div>

        <div
          className="workspace-separator"
          role="separator"
          aria-label={locale === "zh" ? "调整对话区和证据区宽度" : "Resize conversation and evidence panels"}
          aria-orientation="vertical"
          aria-valuemin={splitBounds.min}
          aria-valuemax={splitBounds.max}
          aria-valuenow={conversationWidth}
          aria-valuetext={conversationWidth
            ? `Conversation panel ${Math.round((conversationWidth / splitBounds.total) * 100)} percent`
            : undefined}
          tabIndex={0}
          title={locale === "zh" ? "拖动调整宽度；方向键精确调整；双击恢复默认。" : "Drag to resize. Use arrow keys for precise adjustment. Double-click to reset."}
          onPointerDown={handleSeparatorPointerDown}
          onPointerMove={handleSeparatorPointerMove}
          onPointerUp={finishSeparatorResize}
          onPointerCancel={finishSeparatorResize}
          onKeyDown={handleSeparatorKeyDown}
          onDoubleClick={resetSeparatorWidth}
        >
          <span className="separator-grip" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </div>

        <div className={`workspace-panel evidence-panel ${mobileView === "results" ? "is-mobile-active" : ""}`}>
          <div className="evidence-workspace-header">
            <div>
              <p className="section-kicker">{locale === "zh" ? "决策工作台" : "Decision workspace"}</p>
              <h2>{locale === "zh" ? "证据台" : "Evidence desk"}</h2>
            </div>
            <div className="evidence-workspace-tabs" aria-label={locale === "zh" ? "证据视图" : "Evidence views"}>
              <span className="is-current">{locale === "zh" ? "需求" : "Brief"}</span>
              <span>{locale === "zh" ? "匹配" : "Matches"} {shortlist.length ? `· ${shortlist.length}` : ""}</span>
              <span>{locale === "zh" ? "对比" : "Compare"}</span>
            </div>
          </div>
          <EvidenceSheet
              state={conversationState}
              shortlist={shortlist}
              selectedListing={selectedListing}
              compareIds={compareIds}
              view={evidenceView}
              relaxationOptions={relaxationOptions}
              disabled={isLoading}
              onRemoveConstraint={(message) => void sendMessage(message)}
              onSelectListing={selectListing}
              onToggleCompare={toggleCompare}
              onOpenCompare={() => setEvidenceView("compare")}
              onCloseCompare={() => setEvidenceView("details")}
              onAsk={askAboutListing}
              onChooseTradeoff={(option) => void sendMessage(adjustmentMessage(option))}
              onSelectTradeoffListing={selectTradeoffListing}
            />
        </div>

        <div className={`workspace-panel mobile-brief-panel ${mobileView === "brief" ? "is-mobile-active" : ""}`}>
          <LivingBrief
            state={conversationState}
            disabled={isLoading}
            onRemove={(message) => void sendMessage(message)}
          />
        </div>
      </div>
      </main>
    </LocaleProvider>
  );
}
