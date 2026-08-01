import "server-only";

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import type { ListingRecommendation } from "@/lib/agent/contracts";
import type {
  WorkspaceLocale,
  WorkspaceMessage,
  WorkspaceSession,
  WorkspaceSnapshot,
  WorkspaceUser,
} from "@/lib/workspace/types";

type UserRow = {
  id: string;
  name: string;
  workspace_name: string;
  locale: WorkspaceLocale;
  created_at: number;
  updated_at: number;
};

type SessionRow = {
  id: string;
  title: string;
  status: "active" | "completed";
  messages_json: string;
  state_json: string | null;
  shortlist_json: string;
  selected_listing_id: string | null;
  compare_ids_json: string;
  locale: WorkspaceLocale;
  created_at: number;
  updated_at: number;
};

let database: DatabaseSync | undefined;

function databasePath() {
  return process.env.HOMIE_DB_PATH ?? join(process.cwd(), ".data", "homie.sqlite");
}

function getDatabase() {
  if (database) return database;

  const path = databasePath();
  mkdirSync(dirname(path), { recursive: true });
  database = new DatabaseSync(path);
  database.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      workspace_name TEXT NOT NULL,
      locale TEXT NOT NULL DEFAULT 'en',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS search_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL,
      messages_json TEXT NOT NULL,
      state_json TEXT,
      shortlist_json TEXT NOT NULL,
      selected_listing_id TEXT,
      compare_ids_json TEXT NOT NULL,
      locale TEXT NOT NULL DEFAULT 'en',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS search_sessions_user_updated
      ON search_sessions(user_id, updated_at DESC);
  `);

  return database;
}

function isoTime(timestamp: number) {
  return new Date(timestamp).toISOString();
}

function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function toUser(row: UserRow): WorkspaceUser {
  return {
    id: row.id,
    name: row.name,
    workspaceName: row.workspace_name,
    locale: row.locale,
    createdAt: isoTime(row.created_at),
    updatedAt: isoTime(row.updated_at),
  };
}

function toSession(row: SessionRow): WorkspaceSession {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    messages: parseJson<WorkspaceMessage[]>(row.messages_json, []),
    state: parseJson<WorkspaceSession["state"]>(row.state_json, undefined),
    shortlist: parseJson<WorkspaceSession["shortlist"]>(row.shortlist_json, []),
    selectedListingId: row.selected_listing_id ?? undefined,
    compareIds: parseJson<string[]>(row.compare_ids_json, []),
    locale: row.locale,
    createdAt: isoTime(row.created_at),
    updatedAt: isoTime(row.updated_at),
  };
}

export function getOrCreateUser(userId?: string, locale: WorkspaceLocale = "en") {
  const db = getDatabase();
  const id = userId || randomUUID();
  const now = Date.now();
  const existing = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;

  if (!existing) {
    db.prepare(`
      INSERT INTO users (id, name, workspace_name, locale, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, "Chen Jian", "Personal workspace", locale, now, now);
  }

  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow;
  return toUser(row);
}

export function getWorkspaceSnapshot(userId: string): WorkspaceSnapshot {
  const user = getOrCreateUser(userId);
  const rows = getDatabase()
    .prepare("SELECT * FROM search_sessions WHERE user_id = ? ORDER BY updated_at DESC")
    .all(userId) as unknown as SessionRow[];

  return { user, sessions: rows.map(toSession) };
}

export function saveWorkspaceSession(input: {
  userId: string;
  sessionId: string;
  title: string;
  status: "active" | "completed";
  messages: WorkspaceMessage[];
  state?: WorkspaceSession["state"];
  shortlist: WorkspaceSession["shortlist"];
  selectedListingId?: string;
  compareIds: string[];
  locale: WorkspaceLocale;
}) {
  const db = getDatabase();
  const now = Date.now();
  const existing = db.prepare("SELECT created_at FROM search_sessions WHERE id = ? AND user_id = ?")
    .get(input.sessionId, input.userId) as { created_at: number } | undefined;

  if (existing) {
    db.prepare(`
      UPDATE search_sessions
      SET title = ?, status = ?, messages_json = ?, state_json = ?, shortlist_json = ?,
          selected_listing_id = ?, compare_ids_json = ?, locale = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(
      input.title,
      input.status,
      JSON.stringify(input.messages),
      input.state ? JSON.stringify(input.state) : null,
      JSON.stringify(input.shortlist),
      input.selectedListingId ?? null,
      JSON.stringify(input.compareIds),
      input.locale,
      now,
      input.sessionId,
      input.userId,
    );
  } else {
    db.prepare(`
      INSERT INTO search_sessions (
        id, user_id, title, status, messages_json, state_json, shortlist_json,
        selected_listing_id, compare_ids_json, locale, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      input.sessionId,
      input.userId,
      input.title,
      input.status,
      JSON.stringify(input.messages),
      input.state ? JSON.stringify(input.state) : null,
      JSON.stringify(input.shortlist),
      input.selectedListingId ?? null,
      JSON.stringify(input.compareIds),
      input.locale,
      now,
      now,
    );
  }

  db.prepare("UPDATE users SET locale = ?, updated_at = ? WHERE id = ?")
    .run(input.locale, now, input.userId);

  return getWorkspaceSnapshot(input.userId);
}

export function deleteWorkspaceSession(userId: string, sessionId: string) {
  getDatabase().prepare("DELETE FROM search_sessions WHERE id = ? AND user_id = ?").run(sessionId, userId);
}
