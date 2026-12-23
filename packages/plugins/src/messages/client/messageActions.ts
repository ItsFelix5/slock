import { service } from "@slock/core/solid";
import { copyMessageElement } from "@slock/plugins/message-links/client/api/messageClipboard";
import type { ChannelId, Message } from "@slock/types";

const dialogs = service("shell.dialogs");

const feedback = service("feedback");

const messagesStore = service("messages");

export function copyMessageText(msg: Message) {
  const body = document.querySelector(`[data-message-ts="${CSS.escape(msg.ts)}"] .message-text`);
  if (!(body && copyMessageElement(body)))
    feedback.flash(msg.ts, "Couldn't copy the message text.", "error");
}

export async function deleteOrDismissMessage(channelId: ChannelId, msg: Message) {
  if (msg.deleted || msg.isEphemeral) {
    for (const member of msg.grouped ?? [msg]) messagesStore.dismissMessage(channelId, member.ts);
    return true;
  }
  const confirmed = await dialogs.confirm({
    confirmLabel: "Delete",
    danger: true,
    message: "Delete this message?",
  });
  if (confirmed) messagesStore.deleteMessageAt(channelId, msg.ts);
  return confirmed;
}
