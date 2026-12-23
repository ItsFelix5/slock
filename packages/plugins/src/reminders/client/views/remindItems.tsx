import { service } from "@slock/core/solid";
import type { ActivityMenuProps } from "@slock/plugins/activity/client/api";
import { hasChannel, rowTarget } from "@slock/plugins/activity/client/api";
import type { SavedTarget } from "@slock/plugins/later/client/api";
import type { MessageMenuProps } from "@slock/plugins/messages/client/api";
import { Show } from "solid-js";
import RemindMenu from "./RemindMenu";

const activityStore = service("activity");

export function MessageRemindItem(props: MessageMenuProps) {
  return (
    <RemindMenu close={props.close} target={{ channelId: props.channelId, ts: props.msg.ts }} />
  );
}

export function ActivityRemindItem(props: ActivityMenuProps) {
  const latest = () => props.row.items[0];
  const target = (): SavedTarget | undefined => {
    const item = latest();
    if (item && hasChannel(item)) return rowTarget(props.row);
    return item?.activityType === "saved_reminder" && item.linkedItemId
      ? { id: item.linkedItemId }
      : undefined;
  };
  const markReminderRead = () => {
    if (latest()?.activityType === "saved_reminder")
      activityStore.markActivityItemsRead(props.row.items);
  };
  return (
    <Show when={target()}>
      {(saved) => <RemindMenu close={props.close} onRemind={markReminderRead} target={saved()} />}
    </Show>
  );
}
