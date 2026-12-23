import { defined } from "@slock/core";
import { Slot, service } from "@slock/core/solid";
import { copyMessageLink } from "@slock/plugins/message-links/client/api/messageLinks";
import { MenuItem } from "@slock/ui";
import { Show } from "solid-js";
import { hasChannel, isMarkedViaActivityApi } from "../kinds";
import type { ActivityRow } from "./ActivityRow";

const messageLinks = service("message-links");
const messagesStore = service("messages");
const activityStore = service("activity");

interface ActivityRowMenuItemsProps {
  row: ActivityRow;
  onClose: () => void;
  onSeen: (items: ActivityRow["items"]) => void;
}

export default function ActivityRowMenuItems(props: ActivityRowMenuItemsProps) {
  const latest = () => defined(props.row.items[0]);
  const canUnsubscribe = () => {
    const item = latest();
    return (
      props.row.isThread &&
      !!item.threadTs &&
      !messagesStore.isThreadUnsubscribed(item.channelId, item.threadTs)
    );
  };
  const isUnread = () => activityStore.isActivityItemUnread(latest());

  const run = (fn: () => void) => {
    props.onClose();
    fn();
  };

  const copyLink = () => copyMessageLink(latest().channelId, latest().ts, latest().threadTs);

  const openInSplit = () => {
    const item = latest();
    messageLinks.openMessageInSplit(item.channelId, item.ts, item.threadTs);
  };

  const markRead = () => props.onSeen(props.row.items);
  const markUnread = () => {
    const item = latest();
    if (hasChannel(item) && !isMarkedViaActivityApi(item))
      messagesStore.markMessageUnread(item.channelId, item.ts, item.threadTs);
    activityStore.markActivityItemUnread(item);
  };

  const unsubscribe = () => {
    const item = latest();
    if (!item.threadTs) return;
    messagesStore.unsubscribeFromThread(item.channelId, item.threadTs);
    props.onSeen(props.row.items);
  };

  return (
    <>
      <Show when={hasChannel(latest())}>
        <MenuItem icon="link" onClick={() => run(copyLink)}>
          Copy link
        </MenuItem>
        <MenuItem icon="move-to-split-view" onClick={() => run(openInSplit)}>
          Open in split view
        </MenuItem>
      </Show>
      <Show
        fallback={
          <MenuItem icon="mark-as-unread" onClick={() => run(markUnread)}>
            Mark unread
          </MenuItem>
        }
        when={isUnread()}
      >
        <MenuItem icon="mark-as-read" onClick={() => run(markRead)}>
          Mark read
        </MenuItem>
      </Show>
      <Show when={canUnsubscribe()}>
        <MenuItem icon="notifications-off" onClick={() => run(unsubscribe)}>
          Unsubscribe from thread
        </MenuItem>
      </Show>
      <Slot close={props.onClose} point="activity.menu" row={props.row} />
    </>
  );
}
