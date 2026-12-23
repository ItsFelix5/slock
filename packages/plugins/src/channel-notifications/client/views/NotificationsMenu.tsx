import { service } from "@slock/core/solid";
import type { ChannelMenuProps } from "@slock/plugins/messages/client/api";
import type { ChannelId } from "@slock/types";
import { MenuItem } from "@slock/ui";
import { Show } from "solid-js";

const prefs = service("prefs");
const dms = service("dms");

export type SettingsTarget = { channelId: ChannelId; title: string };

export default function NotificationsMenu(
  props: ChannelMenuProps & { openSettings: (target: SettingsTarget) => void },
) {
  const muted = () => prefs.isChannelMuted(props.channelId);
  const noun = () => (props.isDm ? "conversation" : "channel");
  const run = (action: () => void) => {
    props.close();
    action();
  };

  return (
    <>
      <MenuItem
        disabled={prefs.isNotifyPending(props.channelId, "muted")}
        icon={muted() ? "notifications" : "notifications-off"}
        onClick={() => run(() => prefs.toggleMuteChannel(props.channelId))}
      >
        {muted() ? "Unmute" : "Mute"} {noun()}
      </MenuItem>
      <Show when={!props.isDm || dms.isGroupDm(props.channelId)}>
        <MenuItem
          icon="notifications-just-mentions"
          onClick={() =>
            run(() => props.openSettings({ channelId: props.channelId, title: props.channelTitle }))
          }
        >
          Notification settings
        </MenuItem>
      </Show>
    </>
  );
}
