import type { ChannelId, Ts } from "@slock/types";

export type ReplyRange = { inclusive?: boolean; latest?: Ts; limit: number; oldest?: Ts };

export const replyWindow = (from: Ts): ReplyRange => ({ inclusive: true, limit: 50, oldest: from });

export function repliesPath(channelId: ChannelId, threadTs: Ts, range: ReplyRange): string {
  const query = new URLSearchParams({ limit: String(range.limit) });
  if (range.oldest) query.set("oldest", range.oldest);
  if (range.latest) query.set("latest", range.latest);
  if (range.inclusive) query.set("inclusive", "true");
  return `/api/channels/${channelId}/threads/${threadTs}/messages?${query}`;
}
