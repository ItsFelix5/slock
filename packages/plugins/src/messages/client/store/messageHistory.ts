import type { ChannelMessageTarget, View } from "@slock/plugins/conversations/client/api/types";
import { compareTs, isChannelId } from "@slock/slack";
import type { ChannelId, ConversationViewData, Message, Ts, UserId } from "@slock/types";
import { createStore } from "solid-js";
import type { ThreadRef } from "../api";
import { dropVanished, mergeMessages } from "../api/messageMerge";
import { newestPosted } from "../api/messageOrder";
import { createRecencyEviction } from "../lib/recencyEviction";
import { DEFAULT_HISTORY_API, type MessageHistoryApi } from "./history/historyApi";
import { createHistoryFlags, type HistoryMeta } from "./history/historyFlags";
import { createLiveChanges } from "./history/liveChanges";
import { createPagedLoads } from "./history/pagedLoads";
import { createRemovedMessages } from "./history/removedMessages";
import { createRequestEpochs } from "./history/requestEpoch";
import { loadNewlyVisible } from "./history/visibleLoads";
import { createWindowMerges } from "./history/windowMerges";
import { createHistoryJump } from "./historyJump";
import { createLatestByUser } from "./latestByUser";
import { createReactionMessageCache } from "./reactionMessageCache";
import { ensureMessageList, replaceMessageList, updateMessageList } from "./storeWrites";
import { createThreadReplies } from "./threadReplies";

const KEEP_RECENT_CHANNELS = 30;

export function createMessageHistory(
  deps: {
    visibleMessageTargets: () => ChannelMessageTarget[];
    visibleViews: () => View[];
    visibleThreads: () => ThreadRef[];
    onConversationView?: (view: ConversationViewData) => void;
    onHistoryLoaded?: (channelId: ChannelId, pinCount: number | undefined) => void;
  },
  rawApi: MessageHistoryApi = DEFAULT_HISTORY_API,
) {
  const liveChanges = createLiveChanges();
  const api = liveChanges.guard(rawApi);
  const [messagesByChannel, setMessagesByChannel] = createStore<Record<ChannelId, Message[]>>({});
  const channelLatest = createLatestByUser(messagesByChannel);
  function writeChannels(
    channelId: ChannelId,
    change: (draft: Record<ChannelId, Message[]>) => void,
  ) {
    setMessagesByChannel(change);
    channelLatest.touch(channelId);
  }
  const removed = createRemovedMessages();
  const updateChannelMessages = (
    channelId: ChannelId,
    compute: (existing: Message[]) => Message[],
  ) => writeChannels(channelId, (s) => updateMessageList(s, channelId, compute));
  function replaceMessages(channelId: ChannelId, compute: (existing: Message[]) => Message[]) {
    let result: Message[] = [];
    writeChannels(channelId, (s) => {
      result = removed.without(channelId, compute(s[channelId] ?? []));
      replaceMessageList(s, channelId, result);
    });
    return result;
  }
  const loadedChannels = new Set<ChannelId>();
  const historyCursor = new Map<ChannelId, string | undefined>();
  const newerHistoryBoundary = new Map<ChannelId, Ts>();
  const [historyMeta, setHistoryMeta] = createStore<Record<ChannelId, HistoryMeta>>({});
  const patchMeta = (channelId: ChannelId, patch: Partial<HistoryMeta>) =>
    setHistoryMeta((s) => {
      const meta = s[channelId];
      if (meta) Object.assign(meta, patch);
      else s[channelId] = { hasMore: true, loading: false, ...patch };
    });
  const windowEpochs = createRequestEpochs<ChannelId>();
  const flags = createHistoryFlags(historyMeta);
  const {
    ensureThreadRepliesLoaded,
    hasEarlierReplies,
    hasEarlierRepliesError,
    isLoadingEarlierReplies,
    loadEarlierReplies,
    hasMoreReplies,
    hasMoreRepliesError,
    missingReplies,
    hasThreadError,
    isLoadingMoreReplies,
    loadLatestReplies,
    loadMoreReplies,
    isLoadingThread,
    isThreadStale,
    acceptsLiveReplies,
    refreshThreadReplies,
    resyncThreads,
    dropThreadMessages,
    editThreadList,
    latestThreadMsByUser,
    threadMessages,
    updateThreadMessages,
  } = createThreadReplies({ visibleThreads: deps.visibleThreads });

  const { cacheReactionMessages, editReactionList, reactionMessages } =
    createReactionMessageCache();
  const editChannelList = (channelId: ChannelId, edit: (list: Message[]) => void) =>
    writeChannels(channelId, (s) => edit(ensureMessageList(s, channelId)));
  const { mergeNewer, mergeOlder } = createWindowMerges({
    historyCursor,
    newerHistoryBoundary,
    patchMeta,
    replaceMessages,
  });
  function loadConversationMeta(channelId: ChannelId) {
    api
      .fetchConversationView(channelId)
      .then((view) => deps.onConversationView?.(view))
      .catch(() => {});
  }
  async function loadRecentHistory(channelId: ChannelId) {
    const previous = historyMeta[channelId];
    const replaceAnchoredWindow = previous?.anchored === true;
    const previousHasMore = previous?.hasMore ?? true;
    const epoch = windowEpochs.begin(channelId);
    loadedChannels.add(channelId);
    patchMeta(channelId, {
      anchored: replaceAnchoredWindow,
      hasMore: true,
      hasNewer: replaceAnchoredWindow,
      initialError: false,
      loading: true,
      newerError: false,
      olderError: false,
    });
    const known = [...(messagesByChannel[channelId] ?? [])];
    const history = api.fetchHistory(channelId);
    loadConversationMeta(channelId);
    try {
      const { messages, hasMore, nextCursor, pinCount } = await history;
      if (!windowEpochs.isCurrent(channelId, epoch)) return;
      deps.onHistoryLoaded?.(channelId, pinCount);
      historyCursor.set(channelId, nextCursor);
      newerHistoryBoundary.delete(channelId);
      const oldest = messages[0]?.ts;
      const newestKnown = newestPosted(known)?.ts;
      const detached = !!(oldest && newestKnown && compareTs(newestKnown, oldest) < 0);
      const covers = (ts: Ts) => !hasMore || detached || (!!oldest && compareTs(ts, oldest) >= 0);
      replaceMessages(channelId, (existing) =>
        mergeMessages(
          replaceAnchoredWindow ? [] : dropVanished(existing, known, messages, covers),
          messages,
        ),
      );
      patchMeta(channelId, { anchored: false, hasMore, hasNewer: false, loading: false });
    } catch (err) {
      console.error("Failed to load channel history", channelId, err);
      if (!windowEpochs.isCurrent(channelId, epoch)) return;
      patchMeta(channelId, {
        anchored: replaceAnchoredWindow,
        hasMore: previousHasMore,
        hasNewer: replaceAnchoredWindow,
        initialError: true,
        loading: false,
      });
    }
  }
  loadNewlyVisible({
    // A load under way counts too: a second one would supersede a jump to a linked message.
    atPresent: (id) =>
      !!historyMeta[id]?.loading || (loadedChannels.has(id) && !historyMeta[id]?.anchored),
    load: loadRecentHistory,
    visibleMessageTargets: deps.visibleMessageTargets,
    visibleViews: deps.visibleViews,
  });
  function evictChannel(channelId: ChannelId) {
    windowEpochs.begin(channelId);
    loadedChannels.delete(channelId);
    removed.clear(channelId);
    historyCursor.delete(channelId);
    newerHistoryBoundary.delete(channelId);
    writeChannels(channelId, (s) => {
      delete s[channelId];
    });
    setHistoryMeta((s) => {
      delete s[channelId];
    });
  }
  createRecencyEviction({
    evict: (key) => {
      if (isChannelId(key)) evictChannel(key);
    },
    keepRecent: KEEP_RECENT_CHANNELS,
    visible: () => deps.visibleViews().map((view) => view.id),
  });
  const { loadNewerMessages, loadOlderMessages } = createPagedLoads({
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
  });
  const { ensureChannelMessage, jumpToBeginning, jumpToDate, jumpToTs } = createHistoryJump({
    api,
    historyCursor,
    historyMeta,
    loadedChannels,
    loadConversationMeta,
    loadRecentHistory,
    messagesByChannel,
    newerHistoryBoundary,
    onHistoryLoaded: deps.onHistoryLoaded,
    patchMeta,
    replaceMessages,
    windowEpochs,
  });
  const latestMessageTsMsByUser = (userId: UserId): number | undefined => {
    const inChannels = channelLatest.latestMsByUser(userId);
    const inThreads = latestThreadMsByUser(userId);
    return inChannels === undefined || inThreads === undefined
      ? (inChannels ?? inThreads)
      : Math.max(inChannels, inThreads);
  };
  return {
    ensureChannelMessage,
    ensureThreadRepliesLoaded,
    latestMessageTsMsByUser,
    ...flags,
    forgetRemoved: removed.forget,
    recordLiveChange: liveChanges.record,
    hasEarlierReplies,
    hasEarlierRepliesError,
    isLoadingEarlierReplies,
    loadEarlierReplies,
    hasMoreReplies,
    hasMoreRepliesError,
    missingReplies,
    hasThreadError,
    isLoadingMoreReplies,
    loadLatestReplies,
    loadMoreReplies,
    historyCursor,
    historyMeta,
    isLoadingThread,
    isThreadStale,
    acceptsLiveReplies,
    jumpToBeginning,
    jumpToDate,
    jumpToTs,
    loadedChannels,
    loadOlderMessages,
    loadNewerMessages,
    loadRecentHistory,
    messagesByChannel,
    reactionMessages,
    refreshThreadReplies,
    resyncThreads,
    cacheReactionMessages,
    dropThreadMessages,
    editChannelList,
    editReactionList,
    editThreadList,
    threadMessages,
    updateChannelMessages,
    updateThreadMessages,
  };
}
