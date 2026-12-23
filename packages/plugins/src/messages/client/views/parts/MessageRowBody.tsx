import { Slot } from "@slock/core/solid";
import type { ChannelId, Message, Ts } from "@slock/types";
import type { OpenThreadHandler } from "../../api/messageFocus";
import type { MessageContent } from "../../lib/messageRenderState";
import MessageTextContent from "./MessageTextContent";

export default function MessageRowBody(props: {
  channelId: ChannelId;
  content: MessageContent;
  isEditing: boolean;
  msg: Message;
  onOpenThread?: OpenThreadHandler;
  onStopEdit?: () => void;
  threadTs?: Ts;
  tz?: string;
}) {
  return (
    <>
      <MessageTextContent
        attachments={props.content.visibleAttachments}
        channelId={props.channelId}
        hasEnlargedEmojiOnlyText={props.content.hasEnlargedEmojiOnlyText}
        isEditing={props.isEditing}
        messageText={props.content.messageText}
        msg={props.msg}
        onStopEdit={props.onStopEdit}
        renderBlocks={props.content.renderBlocks}
        replyRef={props.content.replyRef}
        tz={props.tz}
      />
      <Slot
        attachments={props.content.visibleAttachments}
        channelId={props.channelId}
        isEditing={props.isEditing}
        msg={props.msg}
        onOpenThread={props.onOpenThread}
        point="messages.body"
        threadTs={props.threadTs}
      />
    </>
  );
}
