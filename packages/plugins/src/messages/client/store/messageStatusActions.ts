import { createFlags, service } from "@slock/core/solid";
import { defineMutation } from "@slock/plugins/query/client/api";
import { parseTs } from "@slock/slack";
import type { ChannelId, Message, Ts } from "@slock/types";
import { newestPosted } from "../api/messageOrder";
import { tsFromMs, tsJustBefore, tsToMs } from "../lib/tsTime";
import { toggleThreadSubscription } from "../requests/send";

const feedback = service("feedback");
const env = service("env");

type SubscriptionWrite = { channelId: ChannelId; ts: Ts; wasSubscribed: boolean; lastRead: Ts };

export function createMessageStatusActions(deps: {
  clearChannelUnread: (channelId: ChannelId) => void;
  lastReadFor: (channelId: ChannelId) => number | undefined;
  unreadDividerTsFor: (channelId: ChannelId) => number | undefined;
  setLastReadByChannel: (channelId: ChannelId, ts: number) => void;
  setUnreadDividerTs: (channelId: ChannelId, ts: number) => void;
  setUnreadChannelIds: (channelId: ChannelId, unread: boolean) => void;
  setChannelRead: (channelId: ChannelId, ts: Ts) => Promise<boolean>;
  syncChannelRead: (channelId: ChannelId, ts: Ts) => Promise<boolean>;
  setThreadRead: (channelId: ChannelId, threadTs: Ts, ts: Ts) => Promise<boolean>;
  threadReadTsFor: (threadTs: Ts) => Ts | undefined;
  setThreadReadTs: (threadTs: Ts, ts: Ts) => void;
  hasMoreHistory: (channelId: ChannelId) => boolean;
  hasNewerHistory: (channelId: ChannelId) => boolean;
  messagesByChannel: Record<ChannelId, Message[]>;
  threadMessages: Record<Ts, Message[]>;
  patchMessage: (channelId: ChannelId, ts: Ts, patch: Partial<Message>) => void;
}) {
  const { messagesByChannel, threadMessages, patchMessage } = deps;
  const threadUnsubscribed = createFlags<string>();
  const threadKey = (channelId: ChannelId, ts: Ts) => `${channelId}:${ts}`;
  const showSubscribed = ({ channelId, ts }: SubscriptionWrite, subscribed: boolean) => {
    patchMessage(channelId, ts, { isSubscribed: subscribed });
    threadUnsubscribed.set(threadKey(channelId, ts), !subscribed);
  };
  const subscription = defineMutation<SubscriptionWrite, unknown>({
    key: (write) => threadKey(write.channelId, write.ts),
    mode: "single",
    onError: (error, write) => {
      console.error("Failed to update thread subscription", error);
      feedback.flash(write.ts, "Failed to update thread subscription.", "error");
      showSubscribed(write, write.wasSubscribed);
    },
    optimistic: (write) => {
      if (!write.wasSubscribed) deps.setThreadReadTs(write.ts, write.lastRead);
      showSubscribed(write, !write.wasSubscribed);
    },
    run: (write) =>
      toggleThreadSubscription(write.channelId, write.ts, write.wasSubscribed, write.lastRead),
  });
  const isThreadSubscriptionPending = (channelId: ChannelId, ts: Ts) =>
    subscription.pending(threadKey(channelId, ts));
  const isThreadUnsubscribed = (channelId: ChannelId, ts: Ts) =>
    threadUnsubscribed.has(threadKey(channelId, ts));
  function isThreadSubscribed(ts: Ts): boolean {
    return !!threadMessages[ts]?.[0]?.isSubscribed;
  }
  const toggleThreadSubscribed = (channelId: ChannelId, ts: Ts) =>
    subscription.run({
      channelId,
      ts,
      wasSubscribed: isThreadSubscribed(ts),
      lastRead: newestPosted(threadMessages[ts])?.ts ?? ts,
    });

  const unsubscribeFromThread = (channelId: ChannelId, ts: Ts) =>
    subscription.run({ channelId, ts, wasSubscribed: true, lastRead: ts });
  async function markCurrentChannelRead(channelId: ChannelId): Promise<boolean> {
    const loadedLatest = deps.hasNewerHistory(channelId)
      ? undefined
      : newestPosted(messagesByChannel[channelId])?.ts;
    const latest = loadedLatest ?? tsFromMs(env.now());
    const latestMs = tsToMs(latest);
    if (latestMs <= (deps.lastReadFor(channelId) ?? 0)) {
      deps.clearChannelUnread(channelId);
      return true;
    }
    if (!(await deps.syncChannelRead(channelId, latest))) return false;
    deps.clearChannelUnread(channelId);
    deps.setLastReadByChannel(channelId, latestMs);
    return true;
  }
  function isMessageUnread(channelId: ChannelId, ts: Ts, threadTs?: Ts) {
    if (threadTs) {
      const root = threadMessages[threadTs]?.[0];
      const readTs = deps.threadReadTsFor(threadTs) ?? root?.threadLastRead ?? threadTs;
      return ts !== threadTs && Number(ts) > Number(readTs);
    }
    return tsToMs(ts) > (deps.lastReadFor(channelId) ?? 0);
  }
  async function moveReadMarker(
    channelId: ChannelId,
    readTs: Ts,
    options: { flashKey: Ts; failure: string; markUnread: boolean },
  ): Promise<boolean> {
    const priorLastRead = deps.lastReadFor(channelId);
    const priorDivider = deps.unreadDividerTsFor(channelId);
    const readMs = tsToMs(readTs);
    deps.setLastReadByChannel(channelId, readMs);
    deps.setUnreadDividerTs(channelId, readMs);
    if (options.markUnread) deps.setUnreadChannelIds(channelId, true);
    if (await deps.setChannelRead(channelId, readTs)) return true;
    deps.setLastReadByChannel(channelId, priorLastRead ?? 0);
    deps.setUnreadDividerTs(channelId, priorDivider ?? Infinity);
    if (options.markUnread) deps.setUnreadChannelIds(channelId, false);
    feedback.flash(options.flashKey, options.failure, "error");
    return false;
  }
  async function markMessageRead(channelId: ChannelId, ts: Ts): Promise<boolean> {
    const moved = await moveReadMarker(channelId, ts, {
      failure: "Failed to mark as read.",
      flashKey: ts,
      markUnread: false,
    });
    if (!moved) return false;
    const latest = newestPosted(messagesByChannel[channelId])?.ts;
    if (!deps.hasNewerHistory(channelId) && (!latest || latest === ts))
      deps.clearChannelUnread(channelId);
    return true;
  }
  function toggleMessageUnread(channelId: ChannelId, ts: Ts, threadTs?: Ts) {
    if (isMessageUnread(channelId, ts, threadTs)) {
      if (threadTs) return deps.setThreadRead(channelId, threadTs, ts);
      return markMessageRead(channelId, ts);
    }
    return markMessageUnread(channelId, ts, threadTs);
  }
  async function markMessageUnread(channelId: ChannelId, ts: Ts, threadTs?: Ts): Promise<boolean> {
    if (threadTs) {
      const list = threadMessages[threadTs] ?? [];
      const idx = list.findIndex((m) => m.ts === ts);
      const previousTs = newestPosted(list.slice(0, Math.max(idx, 0)))?.ts ?? tsJustBefore(ts);
      if (!(await deps.setThreadRead(channelId, threadTs, previousTs))) {
        feedback.flash(ts, "Failed to mark as unread.", "error");
        return false;
      }
      return true;
    }
    const list = messagesByChannel[channelId] ?? [];
    const idx = list.findIndex((m) => m.ts === ts);
    const previous = newestPosted(list.slice(0, Math.max(idx, 0)));
    const atRealStart = idx !== -1 && !previous && !deps.hasMoreHistory(channelId);
    const previousTs = previous?.ts ?? (atRealStart ? parseTs("0") : tsJustBefore(ts));
    return moveReadMarker(channelId, previousTs, {
      failure: "Failed to mark as unread.",
      flashKey: ts,
      markUnread: true,
    });
  }
  return {
    isThreadSubscribed,
    isThreadSubscriptionPending,
    isThreadUnsubscribed,
    markCurrentChannelRead,
    isMessageUnread,
    markMessageUnread,
    toggleMessageUnread,
    toggleThreadSubscribed,
    unsubscribeFromThread,
  };
}
