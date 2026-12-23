import { firstTruthy } from "@slock/core";
import { Slot, service, usePoint } from "@slock/core/solid";
import { prepareReplyLink } from "@slock/plugins/message-links/client/api/messageLinks";
import type { ThreadPaneContent } from "@slock/plugins/messages/client/api";
import { isMergeableDeleted, isShown } from "@slock/plugins/messages/client/api/deletedMessages";
import { createMessageGrouper } from "@slock/plugins/messages/client/api/groupMessages";
import { createMessageFocus } from "@slock/plugins/messages/client/api/messageFocus";
import ComposerGate from "@slock/plugins/messages/client/api/pane/ComposerGate";
import InPaneSearchBar from "@slock/plugins/messages/client/api/pane/InPaneSearchBar";
import { createInPaneSearch } from "@slock/plugins/messages/client/api/pane/inPaneSearch";
import MessageRows from "@slock/plugins/messages/client/api/pane/MessageRows";
import { createFeedPagination } from "@slock/plugins/messages/client/api/pane/scroll/feedPagination";
import { createFeedScroll } from "@slock/plugins/messages/client/api/pane/scroll/feedScroll";
import type { Message, Ts } from "@slock/types";
import { createResetSignal, isTypingInPane, type Pane } from "@slock/ui";
import { createEffect, createMemo, Show, untrack } from "solid-js";
import { planThreadFocus } from "../lib/threadFocusPlan";
import ThreadHeader from "./ThreadHeader";
import ThreadJumpPills from "./ThreadJumpPills";
import { ThreadEarlierStatus, ThreadLoadStatus, ThreadMoreStatus } from "./ThreadLoadStatus";
import "./ThreadPane.css";

const feedback = service("feedback");
const messagesStore = service("messages");
const scrollAnchors = service("messages.anchors");
const unreadStore = service("unread");

export default function ThreadPane(props: { pane: Pane<ThreadPaneContent> }) {
  const thread = () => props.pane.content;
  const [replyTarget, setReplyTarget] = createResetSignal<{ ts: Ts; permalink: string } | null>(
    () => thread().ts,
    null,
  );

  const groupMessages = createMessageGrouper(isMergeableDeleted);
  const messages = createMemo(() =>
    groupMessages((messagesStore.messagesInThread(thread().ts) ?? []).filter(isShown)),
  );
  const hasMore = () =>
    messagesStore.hasMoreReplies(thread().ts) || messagesStore.missingReplies(thread().ts) > 0;

  const overrides = usePoint("threads.override");
  const override = createMemo(() =>
    firstTruthy(overrides(), (item) => item(thread().channelId, messages()[0])),
  );

  const feed = createFeedScroll({
    isLive: () => !hasMore(),
    onJump: () => pagination.reset(),
    onMove: (direction) => {
      if (!feed.ready()) return;
      scrollAnchors.remember(
        thread().ts,
        feed.atBottom() && !hasMore() ? undefined : feed.topAnchor(),
      );
      pagination.check(direction);
    },
  });

  const loadEarlier = () => void messagesStore.loadEarlierReplies(thread().ts);
  const pagination = createFeedPagination({
    busy: () =>
      messagesStore.isLoadingThread(thread().ts) ||
      messagesStore.isLoadingMoreReplies(thread().ts) ||
      messagesStore.isLoadingEarlierReplies(thread().ts),
    canLoadNewer: () =>
      messagesStore.hasMoreReplies(thread().ts) && !messagesStore.hasMoreRepliesError(thread().ts),
    canLoadOlder: () =>
      messagesStore.hasEarlierReplies(thread().ts) &&
      !messagesStore.hasEarlierRepliesError(thread().ts),
    loadNewer: () => void messagesStore.loadMoreReplies(thread().ts),
    loadOlder: loadEarlier,
    ready: feed.ready,
    scroller: feed.element,
    settle: feed.settle,
    loaded: () => messagesStore.messagesInThread(thread().ts),
  });

  const messageFocus = createMessageFocus(messages, feed, () => thread().channelId, {
    loadLatest: () => messagesStore.loadLatestReplies(thread().ts),
    paneId: props.pane.id,
    onReplyLink: (msg) => void startReply(msg),
    threadTs: () => thread().ts,
  });
  const inPaneSearch = createInPaneSearch(messages, feed, () => props.pane.id);
  const pending = () => !feed.ready() && messages().length > 0;

  const replyTargetMessage = () => messages().find((m) => m.ts === replyTarget()?.ts);
  const jumpToReplyTarget = () => {
    const target = replyTarget();
    if (target) feed.jumpTo(target.ts);
  };
  const cancelReply = () => setReplyTarget(null);

  createEffect(
    () => thread().ts,
    () => {
      feed.reset();
      pagination.reset();
    },
  );

  const focusLanding = (ts: Ts) =>
    untrack(() => {
      if (!isTypingInPane(props.pane.id)) messageFocus.focusMessage(ts);
    });

  let handledFocusKey: string | undefined;
  createEffect(
    () => {
      const { channelId, highlightTs, ts } = thread();
      return {
        channelId,
        highlightTs,
        loading: messagesStore.isLoadingThread(ts),
        msgs: messages(),
        ts,
      };
    },
    ({ channelId, highlightTs, loading, msgs, ts }) => {
      const input = {
        handledKey: handledFocusKey,
        highlightTs,
        loading,
        messages: msgs,
        remembered: scrollAnchors.get(ts),
        repliesExhausted: false,
        ts,
      };
      const plan = (next: typeof input) => untrack(() => planThreadFocus(next));
      let step = plan(input);
      if (step.kind === "load-replies") {
        if (messagesStore.ensureThreadRepliesLoaded(channelId, ts, highlightTs)) return;
        step = plan({ ...input, repliesExhausted: true });
      }
      if (step.kind !== "land") return;
      handledFocusKey = step.key;
      if (step.missingHighlight) feedback.flash("navigation", "Couldn't find that reply.", "error");
      const { landing } = step;
      if (landing.at === "highlight") {
        focusLanding(landing.ts);
        feed.land({ align: "center", at: "row", flash: true, ts: landing.ts });
      } else if (landing.at === "remembered") {
        feed.land({ at: "offset", offset: landing.offset, ts: landing.ts });
      } else {
        focusLanding(landing.ts);
        feed.land({ align: "start", at: "row", ts: landing.ts });
      }
    },
  );

  async function startReply(msg: Message) {
    const t = thread();
    const permalink = await prepareReplyLink(t.channelId, msg.ts, t.ts);
    if (thread() !== t) return;
    if (!permalink) {
      feedback.flash(msg.ts, "Failed to prepare reply link.", "error");
      return;
    }
    setReplyTarget({ permalink, ts: msg.ts });
  }

  unreadStore.trackBottomSeen(
    () => thread().ts,
    () => feed.ready() && feed.atBottom() && !hasMore(),
  );

  return (
    <div class="thread-panel flex-col" data-pane={props.pane.id}>
      <ThreadHeader
        channelId={thread().channelId}
        hasMessages={messages().length > 0}
        override={override()}
        paneId={props.pane.id}
        threadTs={thread().ts}
      />
      <ThreadLoadStatus hasMessages={messages().length > 0} ts={thread().ts} />
      <div
        aria-busy={messagesStore.isLoadingThread(thread().ts) ? "true" : "false"}
        aria-hidden={pending() ? "true" : "false"}
        class={["thread-panel-messages", { "thread-panel-messages-pending": pending() }]}
        onFocusIn={messageFocus.onContainerFocusIn}
        onFocusOut={messageFocus.onContainerFocusOut}
        ref={feed.attach}
        tabindex={-1}
      >
        <Show when={inPaneSearch.open()}>
          <InPaneSearchBar
            matchCount={inPaneSearch.matchCount()}
            matchIndex={inPaneSearch.matchIndex()}
            onClose={inPaneSearch.close}
            onNext={inPaneSearch.goNext}
            onPrev={inPaneSearch.goPrev}
            onQueryInput={inPaneSearch.setQuery}
            query={inPaneSearch.query()}
          />
        </Show>
        <MessageRows
          channelId={thread().channelId}
          editingTs={messageFocus.editingTs}
          focusedTs={messageFocus.focusedTs}
          messages={messages()}
          moreMenuTs={messageFocus.moreMenuTs}
          onJumpToMessage={feed.jumpTo}
          onReplyLink={startReply}
          onStartEdit={messageFocus.onStartEdit}
          onStopEdit={messageFocus.onStopEdit}
          onToggleMoreMenu={messageFocus.onToggleMoreMenu}
          onToggleReactionPicker={messageFocus.onToggleReactionPicker}
          reactionPickerTs={messageFocus.reactionPickerTs}
          gap={<ThreadEarlierStatus onRetry={loadEarlier} ts={thread().ts} />}
          gapAfterTs={messagesStore.hasEarlierReplies(thread().ts) ? thread().ts : undefined}
          threadTs={thread().ts}
        />
        <ThreadMoreStatus ts={thread().ts} />
      </div>
      <ThreadJumpPills
        atBottom={feed.atBottom() && !messagesStore.hasMoreReplies(thread().ts)}
        atTop={feed.atTop()}
        onFirst={() => messageFocus.focusEdge("start")}
        onLatest={() => messageFocus.focusEdge("end")}
      />
      <div class="typing-indicator-anchor composer-overlay">
        <Slot channelId={thread().channelId} point="messages.footer" threadTs={thread().ts} />
        <ComposerGate
          channelId={thread().channelId}
          inThread
          locked={messages()[0]?.isLocked}
          notice={override()?.notice?.()}
        >
          <Slot
            channelId={thread().channelId}
            paneId={props.pane.id}
            placeholder="Reply…"
            point="composer.input"
            replyTo={(() => {
              const rt = replyTarget();
              return rt
                ? {
                    message: replyTargetMessage(),
                    onCancel: cancelReply,
                    onJump: jumpToReplyTarget,
                    onRestore: () => setReplyTarget(rt),
                    onSent: cancelReply,
                    permalink: rt.permalink,
                  }
                : undefined;
            })()}
            threadTs={thread().ts}
          />
        </ComposerGate>
      </div>
    </div>
  );
}
