import { simpleAction } from "@slock/plugins/messages/client/api/simpleAction";
import { copyMessageLink } from "./api/messageLinks";

export const replyLinkAction = simpleAction({
  available: (props) => !!props.onReplyLink,
  icon: "email-reply",
  id: "message-links.reply",
  label: "Reply",
  run: (props) => props.onReplyLink?.(props.msg),
  show: ["bar"],
});

export const copyLinkAction = simpleAction({
  deleted: true,
  icon: "link",
  id: "message-links.copy",
  label: "Copy link",
  run: ({ channelId, msg, threadTs }) => copyMessageLink(channelId, msg.ts, threadTs),
  show: ["menu"],
});
