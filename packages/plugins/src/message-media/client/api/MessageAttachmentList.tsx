import type { Attachment, ChannelId, Message } from "@slock/types";
import { For } from "solid-js";
import AttachmentCard from "../views/AttachmentCard";
import MessageUnfurl from "../views/MessageUnfurl";

export default function MessageAttachmentList(props: {
  attachments?: Attachment[];
  channelId: ChannelId;
  msg: Message;
}) {
  return (
    <For each={props.attachments}>
      {(a) =>
        a.isMessageUnfurl ? (
          <MessageUnfurl attachment={a} />
        ) : (
          <AttachmentCard
            attachment={a}
            context={{
              botId: props.msg.botId,
              botTeamId: props.msg.botTeamId,
              botUserId: props.msg.userId,
              channelId: props.channelId,
              isEphemeral: props.msg.isEphemeral,
              messageTs: props.msg.ts,
              threadTs: props.msg.threadTs,
            }}
          />
        )
      }
    </For>
  );
}
