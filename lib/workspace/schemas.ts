import { z } from "zod";
import { conversationStateSchema } from "@/lib/agent/schemas";

const workspaceMessageSchema = z.object({
  id: z.string().trim().min(1).max(100),
  role: z.enum(["assistant", "user"]),
  content: z.string().max(4_000),
  mode: z.string().optional(),
  stateChanges: z.array(z.object({
    field: z.string(),
    operation: z.string(),
    // JSON.stringify omits properties whose value is undefined when a field is
    // first introduced or cleared. The field/operation are sufficient to replay
    // the visible history, so keep these snapshots optional at the persistence boundary.
    previous: z.unknown().optional(),
    current: z.unknown().optional(),
  })).optional(),
  degraded: z.boolean().optional(),
  state: conversationStateSchema.optional(),
}).strict();

export const workspaceSaveSchema = z.object({
  sessionId: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(160),
  status: z.enum(["active", "completed"]),
  messages: z.array(workspaceMessageSchema).max(200),
  state: conversationStateSchema.optional(),
  shortlist: z.array(z.unknown()).max(20),
  selectedListingId: z.string().trim().max(100).optional(),
  compareIds: z.array(z.string().trim().min(1).max(100)).max(3),
  locale: z.enum(["en", "zh"]),
});
