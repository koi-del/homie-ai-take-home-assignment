import { describe, expect, it } from "vitest";
import {
  clampSplitPaneWidth,
  getDefaultSplitPaneWidth,
  getSplitPaneBounds,
} from "./split-pane";

describe("split pane sizing", () => {
  it("keeps at least 58% of the workspace for evidence", () => {
    const bounds = getSplitPaneBounds(1280);

    expect(bounds.max).toBe(537);
    expect(bounds.total - bounds.max).toBeGreaterThanOrEqual(1280 * 0.58);
  });

  it("caps the conversation rail on wide displays", () => {
    expect(getSplitPaneBounds(2560).max).toBe(680);
  });

  it("uses a balanced responsive default", () => {
    expect(getDefaultSplitPaneWidth(getSplitPaneBounds(1280))).toBe(360);
    expect(getDefaultSplitPaneWidth(getSplitPaneBounds(2048))).toBe(560);
  });

  it("clamps persisted and dragged values to safe bounds", () => {
    const bounds = getSplitPaneBounds(1024);

    expect(clampSplitPaneWidth(100, bounds)).toBe(320);
    expect(clampSplitPaneWidth(800, bounds)).toBe(430);
  });
});
