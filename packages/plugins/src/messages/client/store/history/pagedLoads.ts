import { parseTs } from "@slock/slack";
import type { ChannelId, Message, Ts } from "@slock/types";
import type { Store } from "solid-js";
import { newestPosted } from "../../api/messageOrder";
import type { MessageHistoryApi } from "./historyApi";
import type { HistoryMeta } from "./historyFlags";
import { newerSpanHint } from "./historyWindow";

export function createPagedLoads(deps: {
  api: Pick<MessageHistoryApi, "fetchHistory" | "fetchHistoryNewer">;
  historyCursor: Map<ChannelId, string | undefined>;
  historyMeta: Store<Record<ChannelId, HistoryMeta>>;
  loadedChannels: Set<ChannelId>;
  mergeNewer: (channelId: ChannelId, messages: Message[]) => void;
  mergeOlder: (channelId: ChannelId, messages: Message[]) => void;
  messagesByChannel: Store<Record<ChannelId, Message[]>>;
  newerHistoryBoundary: Map<ChannelId, Ts>;
  patchMeta: (channelId: ChannelId, patch: Partial<HistoryMeta>) => void;
  windowEpochs: {
    current: (key: ChannelId) => number;
    isCurrent: (key: ChannelId, epoch: number) => boolean;
  };
}) {
  const {
    api,
    historyCursor,
    historyMeta,
    loadedChannels,
    mergeNewer,
    mergeOlder,
    messagesByChannel,
    newerHistoryBoundary,
    patchMeta,
    windowEpochs,
  } = deps;

  async function loadOlderMessages(channelId: ChannelId) {
    if (!loadedChannels.has(channelId)) return;
    const meta = historyMeta[channelId];
    if (meta?.loading || meta?.hasMore === false) return;
    const cursor = historyCursor.get(channelId);
    if (!cursor) {
      patchMeta(channelId, { hasMore: false });
      return;
    }
    const epoch = windowEpochs.current(channelId);
    patchMeta(channelId, { loading: true, olderError: false });
    try {
      const { messages: older, hasMore, nextCursor } = await api.fetchHistory(channelId, cursor);
      if (!windowEpochs.isCurrent(channelId, epoch)) return;
      historyCursor.set(channelId, nextCursor);
      mergeOlder(channelId, older);
      patchMeta(channelId, { hasMore, loading: false });
    } catch {
      if (!windowEpochs.isCurrent(channelId, epoch)) return;
      patchMeta(channelId, { loading: false, olderError: true });
    }
  }

  async function loadNewerMessages(channelId: ChannelId) {
    if (!loadedChannels.has(channelId)) return;
    const meta = historyMeta[channelId];
    if (meta?.loading || meta?.hasNewer === false) return;
    const boundary =
      newerHistoryBoundary.get(channelId) ?? newestPosted(messagesByChannel[channelId])?.ts;
    if (!boundary) {
      patchMeta(channelId, { anchored: false, hasNewer: false });
      return;
    }

    const epoch = windowEpochs.current(channelId);
    patchMeta(channelId, { loading: true, newerError: false });
    try {
      const {
        messages: newer,
        hasMore,
        nextCursor,
      } = await api.fetchHistoryNewer(
        channelId,
        boundary,
        newerSpanHint(messagesByChannel[channelId]),
      );
      if (!windowEpochs.isCurrent(channelId, epoch)) return;
      if (hasMore && nextCursor) newerHistoryBoundary.set(channelId, parseTs(nextCursor));
      else newerHistoryBoundary.delete(channelId);
      mergeNewer(channelId, newer);
      patchMeta(
        channelId,
        hasMore
          ? { loading: false, newerError: false }
          : { anchored: false, hasNewer: false, loading: false },
      );
    } catch {
      if (!windowEpochs.isCurrent(channelId, epoch)) return;
      patchMeta(channelId, { loading: false, newerError: true });
    }
  }

  return { loadNewerMessages, loadOlderMessages };
}
