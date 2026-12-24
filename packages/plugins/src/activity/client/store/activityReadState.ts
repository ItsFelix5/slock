import { createFlags } from "@slock/core/solid";
import { retryDecision } from "@slock/plugins/query/client/api/retryDecision";
import { compareTs } from "@slock/slack";
import type { ActivityItem, ChannelId, Ts } from "@slock/types";
import { createMemo, createSignal } from "solid-js";
import {
  activityVersion,
  gatewayActivityCountsSnapshot,
  gatewayActivityPingCount,
  hasChannel,
  isMarkedViaActivityApi,
} from "../kinds";
import type { ActivityItems } from "./activityItems";
import type { VisibleItems } from "./visibleItems";

const GLOW_KINDS = new Set<ActivityItem["kind"]>([
  "thread_reply",
  "channel_mention",
  "usergroup_mention",
  "channel_all",
]);

type ActivityItemReadState = "pending" | "read" | "unread";

export function createActivityReadState(deps: {
  items: ActivityItems;
  activityReadSync: { request: (channelId: ChannelId, ts: Ts) => Promise<boolean> };
  clearChannelUnread: (channelId: ChannelId) => void;
  pingKinds: Set<ActivityItem["kind"]>;
  fetchActivityBadgeCounts: () => Promise<Record<string, number>>;
  fetchChannelLastRead: (channelId: ChannelId) => Promise<number>;
  lastReadByChannel: Record<ChannelId, number | undefined>;
  markActivityRead: (type: string, feedTs: Ts, key: string) => Promise<void>;
  setLastReadByChannel: (channelId: ChannelId, ts: number) => void;
  setThreadRead: (channelId: ChannelId, threadTs: Ts, ts: Ts) => Promise<boolean>;
  threadReadTsFor: (threadTs: Ts) => Ts | undefined;
  visibleItems: VisibleItems;
}) {
  const readLocally = createFlags<string>();
  const patchItem = (id: string, patch: Partial<ActivityItem>) =>
    deps.items.patchWhere((item) => item.id === id, patch);
  const [gatewayActivityCount, setGatewayActivityCount] = createSignal<number>();
  let lastGatewayActivityCountsSnapshot: string | undefined;

  function setGatewayActivityBadgeCounts(activity: Record<string, number> | undefined): boolean {
    if (!activity) return false;
    const nextSnapshot = gatewayActivityCountsSnapshot(activity);
    const changed = nextSnapshot !== lastGatewayActivityCountsSnapshot;
    lastGatewayActivityCountsSnapshot = nextSnapshot;
    setGatewayActivityCount(gatewayActivityPingCount(activity));
    return changed;
  }

  function isBelowReadCursor(item: ActivityItem): boolean {
    if (!hasChannel(item) || isMarkedViaActivityApi(item)) return false;
    if (item.threadTs) {
      const threadCursor = deps.threadReadTsFor(item.threadTs);
      return threadCursor !== undefined && compareTs(item.ts, threadCursor) <= 0;
    }
    const cursor = deps.lastReadByChannel[item.channelId];
    return cursor !== undefined && parseFloat(item.ts) * 1000 <= cursor;
  }

  function activityItemReadState(item: ActivityItem): ActivityItemReadState {
    if (item.kind === "reaction") return "read";
    if (readLocally.has(activityVersion(item)) || isBelowReadCursor(item)) return "read";
    if (item.kind === "thread_reply" && item.unreadCount !== undefined)
      return item.unreadCount > 0 ? "unread" : "read";
    if (item.unread !== undefined) return item.unread ? "unread" : "read";
    return "pending";
  }

  function isActivityItemUnread(item: ActivityItem): boolean {
    return activityItemReadState(item) === "unread";
  }

  function markActivityItemUnread(item: ActivityItem) {
    readLocally.set(activityVersion(item), false);
    patchItem(item.id, {
      unread: true,
      unreadCount: item.unreadCount === undefined ? undefined : Math.max(1, item.unreadCount),
    });
  }

  const attemptedReadCursorBackfill = new Set<ChannelId>();

  const needsReadCursorBackfill = (item: ActivityItem) =>
    hasChannel(item) &&
    !item.threadTs &&
    item.kind !== "reaction" &&
    item.unread !== false &&
    !isMarkedViaActivityApi(item) &&
    deps.lastReadByChannel[item.channelId] === undefined;

  async function backfillMissingReadCursors(items: readonly ActivityItem[]) {
    const channelIds = new Set(items.filter(needsReadCursorBackfill).map((i) => i.channelId));
    const toFetch = [...channelIds].filter((id) => !attemptedReadCursorBackfill.has(id));
    for (const id of toFetch) attemptedReadCursorBackfill.add(id);
    await Promise.all(
      toFetch.map(async (channelId) => {
        try {
          const lastRead = await deps.fetchChannelLastRead(channelId);
          if (deps.lastReadByChannel[channelId] === undefined)
            deps.setLastReadByChannel(channelId, lastRead);
        } catch (error) {
          if (retryDecision(error, 0) === "retry") attemptedReadCursorBackfill.delete(channelId);
        }
      }),
    );
  }

  const unreadPings = (list: readonly ActivityItem[]) =>
    list.filter((i) => deps.pingKinds.has(i.kind) && isActivityItemUnread(i)).length;

  const unreadActivityCount = createMemo(
    () => deps.visibleItems.visible().filter(isActivityItemUnread).length,
  );

  const unreadPingCount = createMemo(() => {
    const gateway = gatewayActivityCount();
    return gateway === undefined
      ? unreadPings(deps.visibleItems.visible())
      : Math.max(0, gateway - deps.visibleItems.hidden().filter(isActivityItemUnread).length);
  });
  const hasUnreadActivity = createMemo(
    () =>
      unreadPingCount() > 0 ||
      deps.visibleItems
        .visible()
        .some(
          (i) => (deps.pingKinds.has(i.kind) || GLOW_KINDS.has(i.kind)) && isActivityItemUnread(i),
        ),
  );

  function markActivityItemsRead(items: readonly ActivityItem[]) {
    const latestTsByChannel = new Map<ChannelId, Ts>();
    const latestByThread = new Map<string, { channelId: ChannelId; threadTs: Ts; ts: Ts }>();
    for (const item of items) {
      if (activityItemReadState(item) === "read") continue;
      if (isMarkedViaActivityApi(item)) {
        const version = activityVersion(item);
        void deps
          .markActivityRead(item.activityType, item.feedTs ?? item.ts, item.id)
          .then(async () => {
            readLocally.set(version, true);
            setGatewayActivityBadgeCounts(await deps.fetchActivityBadgeCounts());
          })
          .catch(() => {});
        continue;
      }
      if (item.kind === "thread_reply" && item.unreadCount !== undefined)
        patchItem(item.id, { unreadCount: 0 });
      if (!hasChannel(item)) {
        readLocally.set(activityVersion(item), true);
        continue;
      }
      if (item.threadTs) {
        const key = `${item.channelId}:${item.threadTs}`;
        const prev = latestByThread.get(key);
        if (!prev || compareTs(item.ts, prev.ts) > 0)
          latestByThread.set(key, {
            channelId: item.channelId,
            threadTs: item.threadTs,
            ts: item.ts,
          });
        continue;
      }
      const prev = latestTsByChannel.get(item.channelId);
      if (!prev || compareTs(item.ts, prev) > 0) latestTsByChannel.set(item.channelId, item.ts);
    }
    for (const [channelId, ts] of latestTsByChannel) {
      if (parseFloat(ts) * 1000 <= (deps.lastReadByChannel[channelId] ?? 0)) continue;
      deps.setLastReadByChannel(channelId, parseFloat(ts) * 1000);

      deps.clearChannelUnread(channelId);
      void deps.activityReadSync.request(channelId, ts);
    }

    for (const { channelId, threadTs, ts } of latestByThread.values())
      void deps.setThreadRead(channelId, threadTs, ts);
  }

  return {
    activityItemReadState,
    backfillMissingReadCursors,
    hasUnreadActivity,
    isActivityItemUnread,
    markActivityItemsRead,
    markActivityItemUnread,
    setGatewayActivityBadgeCounts,
    unreadActivityCount,
    unreadPingCount,
  };
}
