import type { ActivityItem } from "@slock/types";
import { createMemo } from "solid-js";
import type { ActivityItems } from "./activityItems";

export type VisibleItems = ReturnType<typeof createVisibleItems>;

export function createVisibleItems(
  items: ActivityItems,
  isHidden: (item: ActivityItem) => boolean,
) {
  const split = createMemo(() => {
    const visible: ActivityItem[] = [];
    const hidden: ActivityItem[] = [];
    for (const item of items.list) (isHidden(item) ? hidden : visible).push(item);
    return { hidden, visible };
  });
  return { hidden: () => split().hidden, visible: () => split().visible };
}
