import { describe, expect, it } from "vitest";
import { workspaceSaveSchema } from "./schemas";

describe("workspace persistence schema", () => {
  it("accepts state changes whose undefined values were omitted by JSON", () => {
    const result = workspaceSaveSchema.safeParse({
      sessionId: "session-1",
      title: "Common room near NUS",
      status: "active",
      messages: [{
        id: "assistant-1",
        role: "assistant",
        content: "Your brief was updated.",
        stateChanges: [{
          field: "maxRent",
          operation: "set",
          current: 1000,
        }],
      }],
      shortlist: [],
      compareIds: [],
      locale: "en",
    });

    expect(result.success).toBe(true);
  });
});
