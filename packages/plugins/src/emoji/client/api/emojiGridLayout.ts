import type { NavDirection } from "@slock/ui";

export const EMOJI_COLUMNS = 8;
export const ROW_HEIGHT = 38;
const OVERSCAN_PX = 120;

export interface GridRow<T> {
  entries: T[];
  startIndex: number;
  top: number;
}

export const gridHeight = (count: number) => Math.ceil(count / EMOJI_COLUMNS) * ROW_HEIGHT;

export function visibleRows<T>(entries: T[], scrollTop: number, viewport: number): GridRow<T>[] {
  const first = Math.max(0, Math.floor((scrollTop - OVERSCAN_PX) / ROW_HEIGHT));
  const last = Math.ceil((scrollTop + viewport + OVERSCAN_PX) / ROW_HEIGHT);
  const rows: GridRow<T>[] = [];
  for (let row = first; row < last && row * EMOJI_COLUMNS < entries.length; row++) {
    const startIndex = row * EMOJI_COLUMNS;
    rows.push({
      entries: entries.slice(startIndex, startIndex + EMOJI_COLUMNS),
      startIndex,
      top: row * ROW_HEIGHT,
    });
  }
  return rows;
}

export function moveInGrid(
  count: number,
  direction: Extract<NavDirection, "down" | "left" | "right" | "up">,
  index: number,
): number | undefined {
  if (index < 0 || index >= count) return;
  if (direction === "left") return index > 0 ? index - 1 : undefined;
  if (direction === "right") return index < count - 1 ? index + 1 : undefined;
  if (direction === "up") return index >= EMOJI_COLUMNS ? index - EMOJI_COLUMNS : undefined;
  const lastRow = Math.floor((count - 1) / EMOJI_COLUMNS);
  return Math.floor(index / EMOJI_COLUMNS) < lastRow
    ? Math.min(index + EMOJI_COLUMNS, count - 1)
    : undefined;
}

export function scrollTopToReveal(index: number, scrollTop: number, viewport: number): number {
  const top = Math.floor(index / EMOJI_COLUMNS) * ROW_HEIGHT;
  if (top < scrollTop) return top;
  return Math.max(scrollTop, top + ROW_HEIGHT - viewport);
}
