import { sameItems } from "@slock/core";
import { type Accessor, createMemo } from "solid-js";

export function useHeldOrder<T>(held: Accessor<boolean>, ids: Accessor<T[]>): Accessor<T[]> {
  return createMemo<T[]>(
    (previous = []) => {
      const next = ids();
      if (!held()) return next;
      const nextSet = new Set(next);
      const kept = previous.filter((id) => nextSet.has(id));
      const keptSet = new Set(kept);
      return [...kept, ...next.filter((id) => !keptSet.has(id))];
    },
    { equals: sameItems },
  );
}
