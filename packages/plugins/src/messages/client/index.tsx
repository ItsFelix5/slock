import { BlockKitConfirmContext, BlockKitResolverContext } from "@slock/blockkit";
import type { Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import type { View } from "@slock/plugins/conversations/client/api/types";
import { parseSlackPermalink } from "@slock/plugins/message-links/client/api/slackPermalink";
import type { PaneContent } from "@slock/plugins/shell/client/api/types";
import { isChannelId } from "@slock/slack";
import type { ChannelId, Ts } from "@slock/types";
import { narrowPaneContent, type Pane } from "@slock/ui";
import { createSignal, Show } from "solid-js";
import { isShown } from "./api/deletedMessages";
import { defaultMessageLayout } from "./api/messageActionSlots";
import { createMessageFocusRegistry } from "./api/messageFocus";
import { PREVIOUS_MATCH_SHORTCUT } from "./api/pane/InPaneSearchBar";
import { createScrollAnchors } from "./api/pane/scroll/rememberedAnchors";
import { createBlockKitResolver } from "./blockKitResolver";
import { installDocumentTitle } from "./documentTitle";
import { createEntitySource } from "./entitySource";
import { createMessagesStore } from "./store";
import { createMessageEvents } from "./store/events";
import { useMessageShortcuts } from "./useMessageShortcuts";
import { copyTextAction, deleteAction, editAction, markUnreadAction } from "./views/builtInActions";
import ConversationPane from "./views/ConversationPane";
import FeedbackBody from "./views/FeedbackBody";
import MarkReadItem from "./views/MarkReadItem";
import MessageLinkHoverCard, {
  attachmentToHoverPreview,
  messageToHoverPreview,
} from "./views/parts/MessageLinkHoverCard";
import MessageLinkMentionCard from "./views/parts/MessageLinkMentionCard";

function ConversationView(props: { pane: Pane<PaneContent | null> }) {
  return (
    <Show keyed when={narrowPaneContent<PaneContent, View>(props.pane, ["channel", "dm"])}>
      {(pane) => <ConversationPane pane={pane} />}
    </Show>
  );
}

const setup: Setup = (ctx) => {
  const channels = service("channels");
  const dms = service("dms");
  const users = service("users");
  const unread = service("unread");
  const titles = service("titles");
  const panes = service("shell.panes");
  const dialogs = service("shell.dialogs");
  const conversations = service("conversations");
  ctx.onCleanup(ctx.get("ui").shortcuts.declare([PREVIOUS_MATCH_SHORTCUT]));
  const threadsIn = (list: ReturnType<typeof panes.panes>) =>
    list.flatMap(({ content }) =>
      content?.kind === "thread"
        ? [{ channelId: content.channelId, highlightTs: content.highlightTs, ts: content.ts }]
        : [],
    );
  const visibleThreads = () => threadsIn(panes.panes());
  const mountedThreads = () => threadsIn(panes.mountedPanes());
  ctx.add("composer.mentionCard", MessageLinkMentionCard);
  const deletedHooks = ctx.use("messages.deleted");
  const patchHooks = ctx.use("messages.patch");
  const retainHooks = ctx.use("messages.retain");
  const loadedHooks = ctx.use("messages.loaded");
  const messages = createMessagesStore({
    clearChannelUnread: unread.clearChannelUnread,
    currentUser: users.currentUser,
    extendPatch: (current, patch) =>
      Object.assign({}, ...patchHooks().map((hook) => hook(current, patch))),
    lastReadFor: unread.lastReadFor,
    onConversationView: (view) => {
      channels.seedChannel(view.channel);
      channels.patchChannel(view.channel.id, view.channel);
      users.cacheUsers(view.users);
      if (view.lastRead) unread.seedLastRead(view.channel.id, view.lastRead);
    },
    onHistoryLoaded: (channelId, pinCount) => {
      for (const hook of loadedHooks()) hook(channelId, pinCount);
    },
    onMessageDeleted: (channelId, ts) => {
      for (const hook of deletedHooks()) hook(channelId, ts);
    },
    retainsDeleted: (msg) => retainHooks().some((retain) => retain(msg)),
    setChannelRead: unread.setChannelRead,
    setLastReadByChannel: unread.setLastReadByChannel,
    setThreadRead: unread.setThreadRead,
    threadReadTsFor: unread.threadReadTsFor,
    setThreadReadTs: unread.setThreadReadTs,
    setUnreadChannelIds: unread.setUnreadChannelIds,
    setUnreadDividerTs: unread.setUnreadDividerTs,
    syncChannelRead: unread.syncChannelRead,
    unreadDividerTsFor: unread.unreadDividerTsForChannel,
    visibleMessageTargets: conversations.visibleMessageTargets,
    visibleThreads: mountedThreads,
    visibleViews: conversations.mountedViews,
  });
  ctx.provide("messages", messages);
  ctx.provide("messages.anchors", createScrollAnchors());
  ctx.provide("messages.focus", createMessageFocusRegistry());
  installDocumentTitle();
  useMessageShortcuts();
  unread.wireReadTracking({
    hasNewerHistory: messages.hasNewerHistory,
    messagesByChannel: messages.messagesByChannel,
    threadMessages: messages.threadMessages,
    visibleThreads,
    visibleViews: conversations.visibleViews,
  });
  const events = createMessageEvents(messages, { channels, conversations, dms, unread, users });
  for (const handler of events.handlers) ctx.add("realtime.handler", handler);
  ctx.add("realtime.reconnect", events.onReconnect);
  const tabLabel = (content: PaneContent) =>
    content.kind === "channel" || content.kind === "dm" ? titles.label(content.id) : "…";

  const conversationIdentity = (content: PaneContent) =>
    content.kind === "channel" || content.kind === "dm" ? content.id : content;
  ctx.add(
    "shell.pane",
    {
      primary: true,
      kind: "channel",
      identity: conversationIdentity,
      size: 0.5,
      singleton: false,
      tabLabel,
      url: {
        parse: (segment) => (isChannelId(segment) ? { id: segment, kind: "channel" } : null),
        serialize: (content) => (content.kind === "channel" ? content.id : ""),
      },
      view: ConversationView,
    },
    { order: 100 },
  );
  ctx.add(
    "shell.pane",
    {
      primary: true,
      kind: "dm",
      identity: conversationIdentity,
      size: 0.5,
      singleton: false,
      tabLabel,
      url: { parse: () => null, serialize: (content) => (content.kind === "dm" ? content.id : "") },
      view: ConversationView,
    },
    { order: 101 },
  );
  const loadedMessage = (channelId: ChannelId, ts: Ts) =>
    messages.findAllMessageLocations(channelId, ts)[0]?.list.find((m) => m.ts === ts);
  const shownMessage = (channelId: ChannelId, ts: Ts) => {
    const msg = loadedMessage(channelId, ts);
    return !!msg && isShown(msg);
  };
  ctx.add(
    "message-links.load",
    async (channelId, ts, threadTs) =>
      shownMessage(channelId, ts) ||
      (threadTs === ts && (await messages.ensureChannelMessage(channelId, ts))),
  );
  const blockKitResolver = createBlockKitResolver(ctx.use("messages.blockKit"));
  ctx.add("shell.provider", (props) => (
    <BlockKitResolverContext value={blockKitResolver}>
      <BlockKitConfirmContext value={dialogs.confirm}>{props.children}</BlockKitConfirmContext>
    </BlockKitResolverContext>
  ));
  ctx.add("messages.blockKit", {
    wrapLink: (url, trigger, attachments) => {
      const target = parseSlackPermalink(url);
      if (!target) return trigger;
      const unfurl = attachments?.find((a) => a.isMessageUnfurl && a.ts === target.messageTs);
      const loaded = loadedMessage(target.channelId, target.messageTs);
      const knownPreview = unfurl
        ? attachmentToHoverPreview(unfurl)
        : loaded && messageToHoverPreview(loaded);
      return (
        <MessageLinkHoverCard
          channelId={target.channelId}
          knownPreview={knownPreview}
          messageTs={target.messageTs}
          threadTs={target.threadTs}
        >
          {trigger}
        </MessageLinkHoverCard>
      );
    },
  });
  const [lastOpened, setLastOpened] = createSignal<string>();
  ctx.add("conversations.opened", (view) => setLastOpened(view.id));
  ctx.add("blockkit.entitySource", createEntitySource(lastOpened));
  ctx.add("messages.channelMenu", MarkReadItem, { order: 0 });
  ctx.add("messages.body", FeedbackBody, { order: 30 });
  ctx.add("messages.layout", defaultMessageLayout, { id: "messages.layout" });
  ctx.add("messages.action", editAction, { order: 0 });
  ctx.add("messages.action", markUnreadAction, { order: 90 });
  ctx.add("messages.action", copyTextAction, { order: 110 });
  ctx.add("messages.action", deleteAction, { order: 140 });
};

export default setup;
