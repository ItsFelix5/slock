import {
  compareTs,
  parseTs,
  type ReplyRange,
  repliesPath,
  replyError,
  replyWindow,
} from "@slock/slack";
import { apiGet, mapVisibleMessages } from "@slock/slack/client";
import type { ChannelId, Message, RawMessage, Ts } from "@slock/types";

type RepliesReply = { has_more?: boolean; messages?: RawMessage[] };

export type ReplyPage = { edge?: Ts; hasMore: boolean; messages: Message[] };

export type EarlierReplyPage = {
  before: Ts;
  hasEarlier: boolean;
  messages: Message[];
  span: number;
};

export async function fetchRange(
  channelId: ChannelId,
  threadTs: Ts,
  range: ReplyRange,
): Promise<ReplyPage> {
  const data = await apiGet<RepliesReply>(repliesPath(channelId, threadTs, range));
  if (!data.ok) throw replyError(data, "conversations.replies failed");
  const raws = (data.messages ?? []).filter(
    (raw) => raw.ts !== undefined && inRange(parseTs(raw.ts), range),
  );
  const last = raws.at(-1)?.ts;
  return {
    edge: last === undefined ? undefined : parseTs(last),
    hasMore: !!data.has_more,
    messages: mapVisibleMessages(raws),
  };
}

function inRange(ts: Ts, range: ReplyRange): boolean {
  if (range.oldest) {
    const order = compareTs(ts, range.oldest);
    if (range.inclusive ? order < 0 : order <= 0) return false;
  }
  if (range.latest) {
    const order = compareTs(ts, range.latest);
    if (range.inclusive ? order > 0 : order >= 0) return false;
  }
  return true;
}

export function fetchRepliesFrom(channelId: ChannelId, threadTs: Ts, from: Ts): Promise<ReplyPage> {
  return fetchRange(channelId, threadTs, replyWindow(from));
}
