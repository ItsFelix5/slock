import type { ChannelId, Message, Ts } from "@slock/types";

export type LatestMessage = { pending: boolean; ts: Ts };

type DividerView = {
  hasNewer: boolean;
  id: ChannelId;
  lastRead: number;
  latest: LatestMessage | undefined;
};

export type DividerTracker = {
  anchored: ReadonlySet<ChannelId>;
  visible: ReadonlySet<ChannelId>;
};

export type DividerStep = {
  anchors: [ChannelId, number][];
  dropped: ChannelId[];
  tracker: DividerTracker;
};

export type ChannelSnapshot = {
  hasDivider: boolean;
  hasList: boolean;
  hasNewer: boolean;
  id: ChannelId;
  lastRead: number | undefined;
  latest: LatestMessage | undefined;
  seen: Ts | undefined;
  unread: boolean;
  viewed: boolean;
};

export type ThreadSnapshot = {
  channelId: ChannelId;
  latest: LatestMessage | undefined;
  root: Message | undefined;
  ts: Ts;
  viewed: boolean;
};

type ChannelReadPlan = { clear: boolean; mark?: { syncMs?: number; ts: Ts } };
type ThreadReadPlan = { markTs: Ts; root: Message };

const toMs = (ts: Ts) => parseFloat(ts) * 1000;

export function dividerStep(
  prev: DividerTracker | undefined,
  visible: ReadonlySet<ChannelId>,
  candidates: DividerView[],
): DividerStep {
  const dropped = [...(prev?.visible ?? [])].filter((id) => !visible.has(id));
  const anchored = new Set(prev?.anchored);
  for (const id of dropped) anchored.delete(id);
  const anchors: [ChannelId, number][] = [];
  for (const { hasNewer, id, lastRead, latest } of candidates) {
    if (anchored.has(id) || hasNewer || !latest) continue;
    anchored.add(id);
    const hasUnreadGap = lastRead > 0 && toMs(latest.ts) > lastRead;
    anchors.push([id, hasUnreadGap ? lastRead : Infinity]);
  }
  return { anchors, dropped, tracker: { anchored, visible } };
}

export function channelReadPlan(
  { hasDivider, hasNewer, lastRead, latest, seen, unread, viewed }: ChannelSnapshot,
  markedTs: Ts | undefined,
): ChannelReadPlan | undefined {
  if (!hasDivider || hasNewer) return;
  if (!latest || latest.pending) return;
  const upTo = viewed ? latest.ts : seen;
  if (!upTo) return;
  if (markedTs && (lastRead ?? 0) < toMs(markedTs)) return;
  const reachedLatest = upTo === latest.ts;
  if (markedTs === upTo) return reachedLatest ? { clear: unread } : undefined;
  const upToMs = toMs(upTo);
  const advances = upToMs > (lastRead ?? 0);
  if (!(advances || reachedLatest)) return;
  return {
    clear: reachedLatest,
    mark: { syncMs: advances ? upToMs : undefined, ts: upTo },
  };
}

export function threadReadPlan(
  { latest, root, ts, viewed }: ThreadSnapshot,
  markedTs: Ts | undefined,
): ThreadReadPlan | undefined {
  if (!(viewed && root?.isSubscribed)) return;
  if (!latest || latest.ts === ts || latest.pending) return;
  if (markedTs === latest.ts) return;
  return { markTs: latest.ts, root };
}
