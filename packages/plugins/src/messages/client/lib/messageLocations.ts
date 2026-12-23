import { firstTruthy, setBounded } from "@slock/core";
import { isTs } from "@slock/slack";
import type { ChannelId, Message, Ts } from "@slock/types";

export type MessageLocation =
  | { store: "channel"; key: ChannelId }
  | { store: "thread"; key: Ts }
  | { store: "reaction"; key: string };

export type LocatedMessages = { location: MessageLocation; list: Message[] };

const MAX_REMEMBERED_THREADS = 5000;

export function reactionMessageKey(channelId: ChannelId, ts: Ts): string {
  return `${channelId}:${ts}`;
}

export function createMessageLocator(
  messagesByChannel: Record<ChannelId, Message[]>,
  threadMessages: Record<Ts, Message[]>,
  reactionMessages: Record<string, Message[]>,
) {
  const threadKeyByTs = new Map<Ts, Ts>();
  const containing = (list: Message[] | undefined, ts: Ts) =>
    list?.some((m) => m.ts === ts) ? list : undefined;
  function findThread(ts: Ts) {
    const hinted = threadKeyByTs.get(ts);
    const hintedList = hinted === undefined ? undefined : containing(threadMessages[hinted], ts);
    if (hinted !== undefined && hintedList) return { key: hinted, list: hintedList };
    const hit = firstTruthy(Object.keys(threadMessages).filter(isTs), (key) => {
      const list = containing(threadMessages[key], ts);
      return list ? { key, list } : undefined;
    });
    if (hit) {
      setBounded(threadKeyByTs, ts, hit.key, MAX_REMEMBERED_THREADS);
    } else {
      threadKeyByTs.delete(ts);
    }
    return hit;
  }
  return function findMessageLocations(channelId: ChannelId, ts: Ts): LocatedMessages[] {
    const results: LocatedMessages[] = [];
    const inChannel = containing(messagesByChannel[channelId], ts);
    if (inChannel)
      results.push({ list: inChannel, location: { key: channelId, store: "channel" } });
    const thread = findThread(ts);
    if (thread) results.push({ list: thread.list, location: { key: thread.key, store: "thread" } });
    const reactionKey = reactionMessageKey(channelId, ts);
    const reacted = containing(reactionMessages[reactionKey], ts);
    if (reacted) results.push({ list: reacted, location: { key: reactionKey, store: "reaction" } });
    return results;
  };
}
