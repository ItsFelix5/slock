import type { ChannelId, Message, Ts } from "@slock/types";
import { createMemo, For } from "solid-js";
import type { OpenThreadHandler } from "../../api/messageFocus";
import { resolveMessageContent } from "../../lib/messageRenderState";
import AuthoredMessage from "./AuthoredMessage";

export default function DeletedOriginals(props: {
  channelId: ChannelId;
  messages: Message[];
  originals: Message[];
  onOpenThread?: OpenThreadHandler;
  threadTs?: Ts;
}) {
  return (
    <For each={props.originals}>
      {(msg, index) => {
        const content = createMemo(() =>
          resolveMessageContent(msg, {
            channelId: props.channelId,
            hasOpenThread: !!props.onOpenThread,
            messages: () => props.messages,
            threadTs: props.threadTs,
          }),
        );
        const prev = () => props.originals[index() - 1];
        const sameAuthor = () => prev()?.userId === msg.userId && prev()?.botName === msg.botName;
        return (
          <div class="message-deleted-content message-deleted-original">
            <AuthoredMessage
              channelId={props.channelId}
              content={content()}
              focused={false}
              isEditing={false}
              msg={msg}
              onOpenThread={props.onOpenThread}
              showMeta={!sameAuthor()}
              threadTs={props.threadTs}
            />
          </div>
        );
      }}
    </For>
  );
}
