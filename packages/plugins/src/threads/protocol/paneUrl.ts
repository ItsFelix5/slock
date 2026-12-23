import { isChannelId, isTs } from "@slock/slack";
import type { ChannelId, Ts } from "@slock/types";

const THREAD_SEPARATOR = "~";
const PINNED_MARK = "!";

type ThreadSegment = { channelId: ChannelId; pinned?: boolean; ts: Ts };

export function parseThreadSegment(segment: string): ThreadSegment | null {
  const split = segment.indexOf(THREAD_SEPARATOR);
  if (split < 0) return null;
  const channelId = segment.slice(0, split);
  const rest = segment.slice(split + 1);
  const pinned = rest.endsWith(PINNED_MARK);
  const ts = pinned ? rest.slice(0, -1) : rest;
  if (!(isChannelId(channelId) && isTs(ts))) return null;
  return { channelId, pinned: pinned || undefined, ts };
}

export const threadSegment = ({ channelId, pinned, ts }: ThreadSegment) =>
  `${channelId}${THREAD_SEPARATOR}${ts}${pinned ? PINNED_MARK : ""}`;
