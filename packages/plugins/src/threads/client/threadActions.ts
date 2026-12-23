import { service } from "@slock/core/solid";
import { threadRootTs } from "@slock/plugins/messages/client/api/messageFocus";
import { simpleAction } from "@slock/plugins/messages/client/api/simpleAction";

export const threadAction = simpleAction({
  available: (props) => !!props.onOpenThread,
  icon: "threads",
  id: "threads.reply",
  label: "Reply in thread",
  run: (props, event) => props.onOpenThread?.(threadRootTs(props.msg), { pinned: event.shiftKey }),
  show: ["bar"],
});

export const broadcastAction = simpleAction({
  available: ({ msg, threadTs }) =>
    !!threadTs && threadTs !== msg.ts && !msg.isBroadcast && service("messages").isMine(msg),
  icon: "channel",
  id: "threads.broadcast",
  label: "Also send to channel",
  run: ({ channelId, msg }) => service("messages").broadcastThreadReply(channelId, msg.ts),
  show: ["menu"],
});

export const removeBroadcastAction = simpleAction({
  available: ({ msg }) => service("messages").canRemoveBroadcast(msg),
  icon: "channel",
  id: "threads.removeBroadcast",
  label: "Remove from channel",
  run: ({ channelId, msg }) => service("messages").removeThreadReplyBroadcast(channelId, msg.ts),
  show: ["menu"],
});
