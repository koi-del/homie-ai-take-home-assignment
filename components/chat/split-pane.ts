export const SPLIT_PANE_MIN_WIDTH = 320;
export const SPLIT_PANE_MAX_WIDTH = 680;

export type SplitPaneBounds = {
  min: number;
  max: number;
  total: number;
};

export function getSplitPaneBounds(totalWidth: number): SplitPaneBounds {
  const safeTotal = Math.max(totalWidth, SPLIT_PANE_MIN_WIDTH);
  return {
    min: SPLIT_PANE_MIN_WIDTH,
    max: Math.max(
      SPLIT_PANE_MIN_WIDTH,
      Math.min(SPLIT_PANE_MAX_WIDTH, Math.floor(safeTotal * 0.42)),
    ),
    total: safeTotal,
  };
}

export function clampSplitPaneWidth(
  width: number,
  bounds: SplitPaneBounds,
): number {
  return Math.round(Math.min(bounds.max, Math.max(bounds.min, width)));
}

export function getDefaultSplitPaneWidth(bounds: SplitPaneBounds): number {
  const preferred = Math.min(560, Math.max(360, bounds.total * 0.28));
  return clampSplitPaneWidth(preferred, bounds);
}
