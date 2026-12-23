import { service } from "@slock/core/solid";
import { splitReplyLink } from "@slock/plugins/message-links/client/api/replyLink";
import { fetchPermalinkMessage } from "@slock/plugins/slack/client/api";
import { isWaiting } from "@slock/resource";
import type { Attachment, ChannelId, Message, TeamId, Ts } from "@slock/types";
import { Avatar, HoverCard, type useHoverIntent } from "@slock/ui";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, Show } from "solid-js";
import MessageReferenceSnippet from "../../api/cards/MessageReferenceSnippet";
import { isReadable } from "../../api/deletedMessages";
import {
  type MessageAuthorAvatarView,
  resolveAttachmentAuthor,
  resolveMessageAuthorAvatar,
} from "../../api/messageAuthor";
import { attachmentContent, type PreviewContent } from "../../api/preview/previewContent";
import "./MessageLinkHoverCard.css";
import { defineQuery } from "@slock/plugins/query/client/api";

const usersStore = service("users");

export interface HoverPreview extends PreviewContent {
  author: MessageAuthorAvatarView;
  botId?: string;
  botTeamId?: TeamId;
}

export function attachmentToHoverPreview(attachment: Attachment): HoverPreview {
  return {
    ...attachmentContent(attachment),
    author: resolveAttachmentAuthor(attachment, usersStore.userById),
  };
}

export function messageToHoverPreview(msg: Message): HoverPreview | undefined {
  if (!isReadable(msg)) return;
  const { blocks, text } = splitReplyLink(msg);
  const forward =
    blocks || text.trim() ? undefined : msg.attachments?.find((a) => a.isMessageUnfurl);
  if (forward) return attachmentToHoverPreview(forward);
  return {
    attachments: msg.attachments,
    author: resolveMessageAuthorAvatar(msg, usersStore.userById),
    blocks,
    botId: msg.botId,
    botTeamId: msg.botTeamId,
    files: msg.files,
    text,
  };
}

interface PreviewRef {
  channelId: ChannelId;
  messageTs: Ts;
  threadTs: Ts;
}

const linkedMessage = defineQuery<PreviewRef, Message | null>({
  load: async ({ channelId, messageTs, threadTs }) =>
    (await fetchPermalinkMessage(channelId, messageTs, threadTs)) ?? null,
  name: "linkedMessage",
});

export default function MessageLinkHoverCard(props: {
  channelId: ChannelId;
  messageTs: Ts;
  threadTs: Ts;
  anchorClass?: string;
  knownPreview?: HoverPreview;
  children?: JSX.Element;
  anchor?: () => HTMLElement | undefined;
  hoverIntent?: ReturnType<typeof useHoverIntent>;
}) {
  const [open, setOpen] = createSignal(false);

  const fetched = linkedMessage.state(() => {
    if (!open() || props.knownPreview) return;
    const { channelId, messageTs, threadTs } = props;
    return { channelId, messageTs, threadTs };
  });
  const preview = createMemo(() => {
    const message = fetched().data;
    return props.knownPreview ?? (message ? messageToHoverPreview(message) : undefined);
  });

  return (
    <HoverCard
      anchorClass={props.anchorClass}
      anchor={props.anchor}
      hoverIntent={props.hoverIntent}
      content={() => (
        <Show
          fallback={
            <div class="message-link-hovercard-status text-dim text-sm">
              {isWaiting(fetched()) ? "Loading message…" : "Message unavailable"}
            </div>
          }
          when={preview()}
        >
          {(p) => (
            <>
              <div class="message-link-hovercard-head flex-align-center">
                <Avatar size="small" user={p().author} />
                <span class="message-link-hovercard-name">{p().author.name}</span>
              </div>
              <div class="message-link-hovercard-text text-sm">
                <MessageReferenceSnippet
                  attachments={p().attachments}
                  blocks={p().blocks}
                  botId={p().botId}
                  botTeamId={p().botTeamId}
                  botUserId={p().author.id}
                  channelId={props.channelId}
                  files={p().files}
                  text={p().text}
                  textClass="message-link-hovercard-body"
                  threadTs={props.threadTs}
                  thumbnails
                  ts={props.messageTs}
                />
              </div>
            </>
          )}
        </Show>
      )}
      onOpenChange={setOpen}
      panelClass="message-link-hovercard"
      width={420}
    >
      {props.children}
    </HoverCard>
  );
}
