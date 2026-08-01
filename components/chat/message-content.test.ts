import { describe, expect, it } from "vitest";
import { parseMarkdownHeading } from "./message-content";

describe("assistant markdown headings", () => {
  it("recognizes hash headings without exposing the markdown markers", () => {
    expect(parseMarkdownHeading("### Near NUS (Area-Based Indication)"))
      .toEqual({ level: 3, text: "Near NUS (Area-Based Indication)" });
  });

  it("handles an incomplete streamed heading safely", () => {
    expect(parseMarkdownHeading("###")).toEqual({ level: 3, text: "" });
    expect(parseMarkdownHeading("ordinary text")).toBeUndefined();
  });
});
