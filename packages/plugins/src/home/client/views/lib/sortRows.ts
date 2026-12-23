import type { SectionSort } from "@slock/types";

export const DM_SECTION_TYPES = ["direct_messages", "recent_apps"];

export function effectiveSort(type: string, sort: SectionSort | undefined): SectionSort {
  return sort ?? (DM_SECTION_TYPES.includes(type) ? "recent" : "default");
}

export function sortRows<T>(
  rows: T[],
  sort: SectionSort,
  key: { activity: (row: T) => number | undefined; name: (row: T) => string },
): T[] {
  const compare =
    sort === "recent"
      ? (a: T, b: T) => (key.activity(b) ?? 0) - (key.activity(a) ?? 0)
      : (a: T, b: T) => key.name(a).localeCompare(key.name(b));
  return rows.toSorted(compare);
}
