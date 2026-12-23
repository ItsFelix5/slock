import type { TableBlock } from "@slock/types";
import type { TableCell } from "./Table";

export type SortDirection = "asc" | "desc";

const DEFAULT_PAGE_SIZE = 5;

export function pageSizeOf(block: TableBlock): number {
  return Math.min(100, Math.max(1, block.page_size ?? DEFAULT_PAGE_SIZE));
}

export function nextDirection(current: SortDirection | undefined): SortDirection | undefined {
  if (!current) return "asc";
  return current === "asc" ? "desc" : undefined;
}

export function sortRows(
  rows: TableCell[][],
  column: number,
  direction: SortDirection,
  textOf: (cell: TableCell) => string,
): TableCell[][] {
  const numeric = rows.every((row) => row[column]?.type === "raw_number");
  const sign = direction === "asc" ? 1 : -1;
  const compare = (a: TableCell[], b: TableCell[]) => {
    const left = a[column];
    const right = b[column];
    if (numeric) return ((left?.value ?? 0) - (right?.value ?? 0)) * sign;
    const text = (cell: TableCell | undefined) => (cell ? textOf(cell) : "");
    return text(left).localeCompare(text(right), undefined, { numeric: true }) * sign;
  };
  return rows.toSorted(compare);
}
