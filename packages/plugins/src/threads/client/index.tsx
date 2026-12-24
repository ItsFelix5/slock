import type { Setup } from "@slock/core";
import { lazyChunk, service } from "@slock/core/solid";
import type { MessageBodyProps, ThreadPaneContent } from "@slock/plugins/messages/client/api";
import { hasReplies } from "@slock/plugins/messages/client/api/deletedMessages";
import type { PaneContent } from "@slock/plugins/shell/client/api/types";
import { narrowPaneContent, type Pane } from "@slock/ui";
import { Show } from "solid-js";
import { parseThreadSegment, threadSegment } from "../protocol/paneUrl";
import { broadcastAction, removeBroadcastAction, threadAction } from "./threadActions";
import BroadcastBadge from "./views/BroadcastBadge";
import MessageRepliesButton from "./views/MessageRepliesButton";

const ThreadPane = lazyChunk(() => import("./views/ThreadPane"));

function RepliesBody(props: MessageBodyProps) {
  return (
    <Show when={props.onOpenThread && hasReplies(props.msg)}>
      <MessageRepliesButton
        channelId={props.channelId}
        msg={props.msg}
        onOpenThread={props.onOpenThread ?? (() => {})}
      />
    </Show>
  );
}

function ThreadView(props: { pane: Pane<PaneContent | null> }) {
  return (
    <Show keyed when={narrowPaneContent<PaneContent, ThreadPaneContent>(props.pane, "thread")}>
      {(pane) => <ThreadPane pane={pane} />}
    </Show>
  );
}

const setup: Setup = (ctx) => {
  const titles = service("titles");
  const panes = service("shell.panes");
  ctx.add("conversations.opened", (opened) => {
    const thread = panes
      .panes()
      .find(({ content }) => content?.kind === "thread" && !content.pinned);
    if (thread?.content?.kind === "thread" && thread.content.channelId !== opened.id)
      panes.closePane(thread.id);
  });
  ctx.add(
    "shell.pane",
    {
      followsFocus: true,
      kind: "thread",
      singleton: (content) => content.kind !== "thread" || !content.pinned,
      tabLabel: (content) =>
        content.kind === "thread" ? `Thread in ${titles.label(content.channelId)}` : "…",
      url: {
        parse: (segment) => {
          const thread = parseThreadSegment(segment);
          return thread && { ...thread, kind: "thread" };
        },
        serialize: (content) => (content.kind === "thread" ? threadSegment(content) : ""),
      },
      view: ThreadView,
    },
    { order: 10 },
  );
  ctx.add("messages.badge", BroadcastBadge, { order: 30 });
  ctx.add("messages.replies", RepliesBody);
  ctx.add("messages.action", threadAction, { order: 20 });
  ctx.add("messages.action", broadcastAction, { order: 70 });
  ctx.add("messages.action", removeBroadcastAction, { order: 71 });
};

export default setup;
