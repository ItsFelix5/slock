import type { BlockActionContext } from "@slock/blockkit";
import { formatDayTime } from "@slock/core";
import { service } from "@slock/core/solid";
import { channelIconName } from "@slock/plugins/channels/client/api";
import {
  openConversation,
  openConversationInSplit,
} from "@slock/plugins/conversations/client/api/nav";
import { conversationAccess } from "@slock/plugins/dms/client/api/conversationAccess";
import { parseSlackPermalink } from "@slock/plugins/message-links/client/api/slackPermalink";
import { MessageAuthorButton } from "@slock/plugins/messages/client/api/cards/MessageAuthorButton";
import { resolveAttachmentAuthor } from "@slock/plugins/messages/client/api/messageAuthor";
import { defineQuery } from "@slock/plugins/query/client/api";
import { fetchMessagesByIds } from "@slock/plugins/slack/client/api";
import type { Attachment, ChannelId, Message, Ts } from "@slock/types";
import { Avatar, Icon } from "@slock/ui";
import { For, Show } from "solid-js";
import { attachmentUrl } from "../api/attachmentSource";
import AttachmentContent from "./AttachmentContent";
import AttachmentLink from "./AttachmentLink";
import "./AttachmentCard.css";

interface OriginalRef {
  channelId: ChannelId;
  ts: Ts;
}

const lookupOriginal = ({ channelId, ts }: OriginalRef) =>
  fetchMessagesByIds([{ channelId, ts }]).then((messages) => messages.get(`${channelId}:${ts}`));

const originalMessage = defineQuery<OriginalRef, Message | null>({
  load: async (ref) => (await lookupOriginal(ref)) ?? null,
  name: "originalMessage",
});
const usersStore = service("users");
const titles = service("titles");
const env = service("env");

const hasInteractiveBlocks = (blocks: Attachment["blocks"]) =>
  !!blocks?.some(
    (block) => block.type === "actions" || (block.type === "section" && block.accessory),
  );

export default function MessageUnfurl(props: { attachment: Attachment }) {
  const a = props.attachment;
  const author = () => resolveAttachmentAuthor(a, usersStore.userById);
  const permalink = attachmentUrl(a.fromUrl);
  const target = permalink ? parseSlackPermalink(permalink) : null;
  const isReply = !!target && target.threadTs !== target.messageTs;
  const canViewMessage = () => !a.channelId || conversationAccess(a.channelId).openable;
  const location = () => (a.channelId ? titles.label(a.channelId) : "");
  const locationLabel = () => {
    const label = location();
    return label.startsWith("#") ? label.slice(1) : label;
  };
  const onChannelLinkClick = (event: MouseEvent) => {
    if (!a.channelId || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey)
      return;
    event.preventDefault();
    if (event.shiftKey) {
      openConversationInSplit(a.channelId);
      return;
    }
    openConversation(a.channelId);
  };
  const original = originalMessage.state(() => {
    const { channelId, ts } = a;
    return hasInteractiveBlocks(a.blocks) && channelId && ts ? { channelId, ts } : undefined;
  });
  const blockContext = (): BlockActionContext | undefined => {
    const message = original().data;
    if (!(message?.botId && a.channelId && a.ts)) return;
    return {
      botId: message.botId,
      botTeamId: message.botTeamId,
      channelId: a.channelId,
      messageTs: a.ts,
    };
  };
  const openAuthorProfile = async () => {
    const { channelId, ts } = a;
    if (!(channelId && ts)) return;
    const userId = a.authorId ?? (await lookupOriginal({ channelId, ts }))?.userId;
    if (userId) usersStore.openUserProfile(userId);
  };

  return (
    <div class="attachment-card flex-col">
      <div class="attachment-header flex-align-center">
        <Avatar size="small" user={author()} />
        <MessageAuthorButton
          disabled={!(a.channelId && a.ts)}
          name={author().name}
          onClick={openAuthorProfile}
          truncate
        />
        <span class="attachment-header-time">{a.ts ? formatDayTime(a.ts, env.now()) : null}</span>
      </div>
      <AttachmentContent attachment={a} context={blockContext()} />
      <For each={a.children}>{(child) => <MessageUnfurl attachment={child} />}</For>
      <Show when={a.channelId || permalink}>
        <div class="attachment-footer flex-align-center">
          <Show when={a.channelId}>
            {(channelId) => (
              <Show
                fallback={
                  <span class="attachment-channel-link flex-align-center">
                    <Icon name="lock" size={12} />
                    <span class="truncate">{locationLabel()}</span>
                  </span>
                }
                when={conversationAccess(channelId()).openable}
              >
                <a
                  class="attachment-link attachment-channel-link flex-align-center"
                  href={`/${encodeURIComponent(channelId())}`}
                  onClick={onChannelLinkClick}
                >
                  <Icon name={channelIconName(conversationAccess(channelId()).locked)} size={12} />
                  <span class="truncate">{locationLabel()}</span>
                </a>
              </Show>
            )}
          </Show>
          <Show when={canViewMessage() && permalink}>
            <Show when={a.channelId}>
              <span>·</span>
            </Show>
            <AttachmentLink class="attachment-view-message" href={permalink}>
              {isReply ? "View reply" : "View message"}
            </AttachmentLink>
          </Show>
        </div>
      </Show>
    </div>
  );
}
