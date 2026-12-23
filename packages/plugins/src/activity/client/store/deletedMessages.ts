import type { ActivityItem, ChannelId, FeedEntry, Message, Ts, User } from "@slock/types";
import { untrack } from "solid-js";
import { channelPostKey, isOwnOrUnresolved } from "../kinds";
import type { ActivityItems } from "./activityItems";

export function createDeletedMessages(deps: {
  currentUser: () => User | undefined;
  items: ActivityItems;
  newestReply?: (threadTs: Ts, deletedTs: Ts) => Message | undefined;
  resolveActivityEntry: (entry: FeedEntry, batch?: Map<string, Message>) => ActivityItem;
}) {
  function replacementFor(item: ActivityItem, deletedTs: Ts): ActivityItem | undefined {
    const reply =
      item.kind === "thread_reply" && item.threadTs
        ? deps.newestReply?.(item.threadTs, deletedTs)
        : undefined;
    const me = deps.currentUser();
    if (!(reply && me)) return;
    const resolved = deps.resolveActivityEntry(
      {
        ...item,
        attachments: undefined,
        blocks: undefined,
        files: undefined,
        text: undefined,
        ts: reply.ts,
        unreadCount: item.unreadCount && item.unreadCount - 1,
      },
      new Map([[channelPostKey(item.channelId, reply.ts), reply]]),
    );
    return isOwnOrUnresolved(resolved, me) ? undefined : resolved;
  }

  function removeActivityForMessage(channelId: ChannelId, ts: Ts): void {
    const hit = untrack(() =>
      deps.items.list.filter((item) => item.channelId === channelId && item.ts === ts),
    );
    for (const item of hit) {
      const replacement = replacementFor(item, ts);
      if (replacement) deps.items.patchWhere((known) => known.id === item.id, replacement);
      else deps.items.removeWhere((known) => known.id === item.id);
    }
  }

  function removeThreadActivity(channelId: ChannelId, threadTs: Ts): void {
    deps.items.removeWhere(
      (item) =>
        item.kind === "thread_reply" && item.channelId === channelId && item.threadTs === threadTs,
    );
  }

  return { removeActivityForMessage, removeThreadActivity };
}
