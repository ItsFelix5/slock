import type { Message, UserId } from "@slock/types";
import { createMemo, createSignal, untrack } from "solid-js";
import { tsToMs } from "../lib/tsTime";

function latestByUser(list: Message[]): Map<UserId, number> {
  const latest = new Map<UserId, number>();
  for (const m of list) {
    if (!m.userId || m.deleted || m.kind !== "normal") continue;
    const ms = tsToMs(m.ts);
    if (ms > (latest.get(m.userId) ?? 0)) latest.set(m.userId, ms);
  }
  return latest;
}

export function createLatestByUser<K extends string>(lists: Record<K, Message[]>) {
  const byList = new Map<K, Map<UserId, number>>();
  const touchedAt = new Map<K, number>();
  let writes = 0;
  const [committed, setCommitted] = createSignal(0);

  function touch(key: K) {
    touchedAt.set(key, ++writes);
    setCommitted(writes);
  }

  const index = createMemo(
    () => {
      const through = committed();
      untrack(() => {
        for (const [key, at] of touchedAt) {
          if (at > through) continue;
          touchedAt.delete(key);
          const list = lists[key];
          if (list) byList.set(key, latestByUser(list));
          else byList.delete(key);
        }
      });
      return byList;
    },
    { equals: false },
  );

  function latestMsByUser(userId: UserId): number | undefined {
    let latest: number | undefined;
    for (const perUser of index().values()) {
      const ms = perUser.get(userId);
      if (ms !== undefined && (latest === undefined || ms > latest)) latest = ms;
    }
    return latest;
  }

  return { latestMsByUser, touch };
}
