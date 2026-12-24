import {
  BlockKit,
  ChannelScopeContext,
  MessageAttachmentsContext,
  Mrkdwn,
  TimeAnchorContext,
} from "@slock/blockkit";
import { firstTruthy } from "@slock/core";
import { Slot, service, usePoint } from "@slock/core/solid";
import { encodeReplyLink, withReplyLink } from "@slock/plugins/message-links/client/api/replyLink";
import { RELAY_BOT_ID } from "@slock/slack";
import type { Attachment, ChannelId, Message } from "@slock/types";
import { createMemo, Show } from "solid-js";
import type { MessageContent } from "../../lib/messageRenderState";
import { deleteOrDismissMessage } from "../../messageActions";
import EditedLabel from "./EditedLabel";

const messagesStore = service("messages");
const usersStore = service("users");

export default function MessageTextContent(props: {
  attachments: Attachment[] | undefined;
  channelId: ChannelId;
  hasEnlargedEmojiOnlyText: boolean;
  isEditing: boolean;
  messageText: string;
  msg: Message;
  onStopEdit?: () => void;
  renderBlocks: MessageContent["renderBlocks"];
  replyRef: MessageContent["replyRef"];
  tz: string | undefined;
}) {
  const quotes = usePoint("messages.quote");
  const quote = createMemo(() => firstTruthy(quotes(), (item) => item(props.msg, props.channelId)));
  const tailHiders = usePoint("messages.hiddenTail");
  const hiddenTail = createMemo(() => {
    const blocks = props.renderBlocks;
    return blocks ? Math.max(0, ...tailHiders().map((hide) => hide(props.msg, blocks))) : 0;
  });
  const splitAt = () => (props.renderBlocks?.length ?? 0) - hiddenTail();
  const shownBlocks = () => props.renderBlocks?.slice(0, splitAt());
  const hiddenBlocks = () => props.renderBlocks?.slice(splitAt()) ?? [];

  return (
    <Show
      fallback={
        <Slot
          channelId={props.channelId}
          point="composer.input"
          editing={{
            initialAttachments: props.attachments,
            initialBlocks: props.renderBlocks,
            initialFiles: props.msg.files,
            initialText: props.messageText,
            newFilesError:
              props.msg.botId === RELAY_BOT_ID
                ? "Files can't be added to @channel messages."
                : undefined,
            onCancel: () => props.onStopEdit?.(),
            onSave: async (text, blocks, fileIds, removedAttachmentIds) => {
              if (!(text.trim() || fileIds?.length)) {
                const deleted = await deleteOrDismissMessage(props.channelId, props.msg);
                if (deleted) props.onStopEdit?.();
                return deleted;
              }
              const url = props.replyRef?.url;
              const saved = await messagesStore.editMessageText(
                props.channelId,
                props.msg.ts,
                url ? encodeReplyLink(url) + text : text,
                url && blocks ? withReplyLink(blocks, url) : blocks,
                fileIds,
                removedAttachmentIds,
              );
              if (saved) props.onStopEdit?.();
              return saved;
            },
          }}
        />
      }
      when={!props.isEditing}
    >
      <Show
        fallback={
          <Show when={props.messageText || props.renderBlocks}>
            <div
              class={[
                "message-text",
                {
                  "message-emoji-only": props.hasEnlargedEmojiOnlyText,
                },
              ]}
            >
              <ChannelScopeContext value={props.channelId}>
                <MessageAttachmentsContext value={() => props.msg.attachments}>
                  <TimeAnchorContext
                    value={{
                      get ms() {
                        return parseFloat(props.msg.ts) * 1000;
                      },
                      get tz() {
                        return props.tz;
                      },
                    }}
                  >
                    <Show
                      fallback={
                        <>
                          <Mrkdwn text={props.messageText} />
                          <Show when={props.msg.edited}>
                            <EditedLabel msg={props.msg} />
                          </Show>
                        </>
                      }
                      when={shownBlocks()}
                    >
                      {(blocks) => (
                        <BlockKit
                          blocks={blocks()}
                          context={{
                            botId: props.msg.botId,
                            botTeamId: props.msg.botTeamId,
                            botUserId: props.msg.userId,
                            channelId: props.channelId,
                            isEphemeral: props.msg.isEphemeral,
                            messageTs: props.msg.ts,
                            threadTs: props.msg.threadTs,
                          }}
                          onBlocksChange={
                            props.msg.userId === usersStore.currentUserId() &&
                            !props.msg.isEphemeral
                              ? (next) =>
                                  messagesStore.editMessageText(
                                    props.channelId,
                                    props.msg.ts,
                                    props.msg.text,
                                    [...next, ...hiddenBlocks()],
                                  )
                              : undefined
                          }
                          trailing={props.msg.edited ? <EditedLabel msg={props.msg} /> : undefined}
                        />
                      )}
                    </Show>
                  </TimeAnchorContext>
                </MessageAttachmentsContext>
              </ChannelScopeContext>
            </div>
          </Show>
        }
        when={quote()}
      >
        {(content) => content()}
      </Show>
    </Show>
  );
}
