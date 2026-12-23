import { service } from "@slock/core/solid";
import { simpleAction } from "../api/simpleAction";
import { copyMessageText, deleteOrDismissMessage } from "../messageActions";

export const editAction = simpleAction({
  available: ({ msg }) => service("messages").isMine(msg),
  icon: "edit",
  id: "messages.edit",
  label: "Edit message",
  run: (props) => props.onEditRequest(),
  show: ["bar", "menu"],
});

export const markUnreadAction = simpleAction({
  icon: "mark-as-unread",
  id: "messages.markUnread",
  label: "Mark unread",
  run: ({ channelId, msg, threadTs }) =>
    service("messages").toggleMessageUnread(channelId, msg.ts, threadTs),
  show: ["menu"],
  state: ({ channelId, msg, threadTs }) => ({
    label: service("messages").isMessageUnread(channelId, msg.ts, threadTs)
      ? "Mark read"
      : "Mark unread",
  }),
});

export const copyTextAction = simpleAction({
  deleted: true,
  icon: "text",
  id: "messages.copyText",
  label: "Copy text",
  run: ({ msg }) => copyMessageText(msg),
  show: ["menu"],
});

export const deleteAction = simpleAction({
  available: ({ msg }) => msg.deleted || msg.isEphemeral || service("messages").isMine(msg),
  danger: true,
  deleted: true,
  icon: "trash",
  id: "messages.delete",
  label: "Delete message",
  run: ({ channelId, msg }) => deleteOrDismissMessage(channelId, msg),
  show: ["menu"],
});
