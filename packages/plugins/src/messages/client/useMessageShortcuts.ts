import { service } from "@slock/core/solid";
import { copyMessageLink } from "@slock/plugins/message-links/client/api/messageLinks";
import type { Message, Ts } from "@slock/types";
import { toggleClamps, useListShortcuts, useShortcut } from "@slock/ui";
import { hasReplies } from "./api/deletedMessages";
import { resolveProfileUserId } from "./api/messageAuthor";
import { type ActiveMessageFocus, threadRootTs } from "./api/messageFocus";
import { copyMessageText, deleteOrDismissMessage } from "./messageActions";
import { openMessageItem } from "./openMessageItem";

const usersStore = service("users");
const messagesStore = service("messages");
const focusRegistry = service("messages.focus");
const active = () => focusRegistry.active();

export function useMessageShortcuts() {
  const enabled = () => active()?.focusedTs() != null;
  const liveEnabled = () => active()?.focusedLiveTs() != null;
  const withFocused = (run: (focus: ActiveMessageFocus, ts: Ts) => void) => () => {
    const focus = active();
    const ts = focus?.focusedTs();
    if (focus && ts != null) run(focus, ts);
  };
  const withMessage =
    (run: (focus: ActiveMessageFocus, msg: Message, event: KeyboardEvent) => void) =>
    (event: KeyboardEvent) => {
      const focus = active();
      const msg = focus?.focusedMessage();
      if (focus && msg) run(focus, msg, event);
    };

  useListShortcuts({
    allowInInputs: false,
    enabled,
    move: (direction) => {
      const focus = active();
      if (direction === "start") focus?.focusEdge("start");
      else if (direction === "end") focus?.focusEdge("end");
      else focus?.moveFocus(direction === "down" ? 1 : -1);
    },
  });

  useShortcut({
    combo: { key: "r" },
    enabled: () => {
      const focus = active();
      const msg = focus?.focusedMessage();
      if (focus?.callbacks.onOpenThread && msg && hasReplies(msg)) return enabled();
      return liveEnabled() && !!(focus?.callbacks.onOpenThread || focus?.callbacks.onReplyLink);
    },
    handler: withMessage(({ callbacks }, msg, event) => {
      if (callbacks.onOpenThread)
        callbacks.onOpenThread(threadRootTs(msg), { pinned: event.shiftKey });
      else callbacks.onReplyLink?.(msg);
    }),
    id: "messages.reply",
    label: "Reply",
    scope: "messages",
    group: "Message actions",
    splitModifier: true,
  });

  useShortcut({
    combo: { key: "a" },
    enabled: liveEnabled,
    handler: withFocused((focus, ts) => focus.toggleReactionPicker(ts)),
    id: "messages.react",
    label: "Add a reaction",
    scope: "messages",
    group: "Message actions",
  });

  useShortcut({
    combo: { key: "c" },
    enabled,
    handler: withFocused((focus, ts) => {
      const channelId = focus.channelId();
      if (channelId) copyMessageLink(channelId, ts, focus.callbacks.threadTs?.());
    }),
    id: "messages.copyLink",
    label: "Copy link",
    scope: "messages",
    group: "Message actions",
  });

  useShortcut({
    combo: { key: "y" },
    enabled,
    handler: withMessage((_, msg) => copyMessageText(msg)),
    id: "messages.copyText",
    label: "Copy text",
    scope: "messages",
    group: "Message actions",
  });

  useShortcut({
    combo: { key: "v" },
    enabled,
    handler: withMessage((_, msg) => {
      const id = resolveProfileUserId(msg);
      if (id) usersStore.openUserProfile(id);
    }),
    id: "messages.viewProfile",
    label: "View author's profile",
    scope: "messages",
    group: "Message actions",
  });

  useShortcut({
    combo: { key: "u" },
    enabled: liveEnabled,
    handler: withFocused((focus, ts) => {
      const channelId = focus.channelId();
      if (channelId) messagesStore.toggleMessageUnread(channelId, ts, focus.callbacks.threadTs?.());
    }),
    id: "messages.markUnread",
    label: "Toggle unread",
    scope: "messages",
    group: "Message actions",
  });

  useShortcut({
    combo: { key: "e" },
    enabled: () => enabled() && !!active()?.isOwnEditableMessage(),
    handler: withFocused((focus, ts) => focus.startEdit(ts)),
    id: "messages.edit",
    label: "Edit message",
    scope: "messages",
    group: "Message actions",
  });

  useShortcut({
    combo: { key: "Delete" },
    enabled: () => {
      const focus = active();
      const msg = focus?.focusedMessage();
      return enabled() && (!!focus?.isOwnEditableMessage() || !!msg?.deleted || !!msg?.isEphemeral);
    },
    handler: withFocused((focus) => {
      const msg = focus.focusedMessage();
      const channelId = focus.channelId();
      if (msg && channelId) deleteOrDismissMessage(channelId, msg);
    }),
    id: "messages.delete",
    label: "Delete message",
    scope: "messages",
    group: "Message actions",
  });

  useShortcut({
    combo: { key: "o" },
    enabled,
    handler: ({ target }) => {
      const row = target instanceof Element ? target.closest("[data-message-ts]") : null;
      if (row) openMessageItem(row);
    },
    id: "messages.open",
    label: "Open link, mention or file",
    scope: "messages",
    group: "Message actions",
  });

  useShortcut({
    combo: { key: "x" },
    enabled,
    handler: ({ target }) => {
      const row = target instanceof Element ? target.closest("[data-message-ts]") : null;
      const deleted = row?.querySelector<HTMLElement>(".message-deleted-toggle");
      if (deleted) deleted.click();
      else if (row) toggleClamps(row);
    },
    id: "messages.showMore",
    label: "Show more or less",
    scope: "messages",
    group: "Message actions",
  });

  useShortcut({
    combo: { key: "." },
    enabled,
    handler: withFocused((focus, ts) => focus.toggleMoreMenu(ts)),
    id: "messages.moreActions",
    label: "More actions",
    scope: "messages",
    group: "Message actions",
  });
}
