import { service } from "@slock/core/solid";
import type { ChannelId, Message, Ts } from "@slock/types";
import { createMemo, Show } from "solid-js";
import ReplyReferenceRow from "../../api/cards/ReplyReferenceRow";
import type { MessageContent } from "../../lib/messageRenderState";

const messagesStore = service("messages");

export default function RowReferences(props: {
  channelId: ChannelId;
  content: MessageContent;
  messageByTs: () => Map<Ts, Message>;
  msg: Message;
  onJumpToMessage?: (ts: Ts) => void;
  onOpenThread?: (ts: Ts) => void;
}) {
  const referencedMessage = createMemo(() => {
    const ref = props.content.replyRef;
    if (!ref) return;
    return (
      props.messageByTs().get(ref.ts) ??
      messagesStore
        .findAllMessageLocations(ref.channelId, ref.ts)[0]
        ?.list.find((m) => m.ts === ref.ts)
    );
  });
  const replyUnfurl = createMemo(() => {
    const ref = props.content.replyRef;
    return ref
      ? props.msg.attachments?.find((a) => a.isMessageUnfurl && a.ts === ref.ts)
      : undefined;
  });
  const threadParent = createMemo(() => {
    const rootTs = props.msg.threadTs;
    if (!(props.content.showThreadContext && rootTs)) return;
    return (
      props.msg.threadRoot ??
      props.messageByTs().get(rootTs) ??
      messagesStore
        .findAllMessageLocations(props.channelId, rootTs)[0]
        ?.list.find((m) => m.ts === rootTs)
    );
  });
  const hasNewerReplies = () => {
    const latest = threadParent()?.latestReply;
    return !!latest && latest > props.msg.ts;
  };

  return (
    <>
      <Show when={props.content.replyRef}>
        {(ref) => (
          <ReplyReferenceRow
            attachment={replyUnfurl()}
            message={referencedMessage()}
            onJump={() => props.onJumpToMessage?.(ref().ts)}
            permalink={ref().url}
          />
        )}
      </Show>
      <Show when={props.content.showThreadContext && props.msg.threadTs}>
        {(threadTs) => (
          <ReplyReferenceRow
            icon="threads"
            message={threadParent()}
            newerReplies={hasNewerReplies()}
            onJump={() => props.onOpenThread?.(threadTs())}
          />
        )}
      </Show>
    </>
  );
}
