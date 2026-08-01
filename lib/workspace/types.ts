import type {
  AgentTurnMode,
  ConversationState,
  ListingRecommendation,
  StateChange,
} from "@/lib/agent/contracts";

export type WorkspaceLocale = "en" | "zh";

export type WorkspaceMessage = {
  id: string;
  role: "assistant" | "user";
  content: string;
  mode?: AgentTurnMode;
  stateChanges?: StateChange[];
  degraded?: boolean;
  state?: ConversationState;
};

export type WorkspaceUser = {
  id: string;
  name: string;
  workspaceName: string;
  locale: WorkspaceLocale;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceSession = {
  id: string;
  title: string;
  status: "active" | "completed";
  messages: WorkspaceMessage[];
  state?: ConversationState;
  shortlist: ListingRecommendation[];
  selectedListingId?: string;
  compareIds: string[];
  locale: WorkspaceLocale;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceSnapshot = {
  user: WorkspaceUser;
  sessions: WorkspaceSession[];
};
