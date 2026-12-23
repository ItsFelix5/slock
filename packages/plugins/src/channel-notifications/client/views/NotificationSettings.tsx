import { service } from "@slock/core/solid";
import type { ChannelId, NotifyLevel } from "@slock/types";
import { Modal, ModalHeader, SegmentedControl, Switch } from "@slock/ui";
import { For, Show } from "solid-js";
import "./NotificationSettings.css";

const prefs = service("prefs");
const dms = service("dms");

const LEVELS: { label: string; value: NotifyLevel }[] = [
  { label: "All messages", value: "everything" },
  { label: "Mentions", value: "mentions_dms" },
  { label: "Nothing", value: "nothing" },
];

function LevelField(props: { channelId: ChannelId; device: "desktop" | "mobile"; label: string }) {
  const fallback = () => {
    const global = prefs.globalNotifications();
    if (!global) return;
    if (dms.isGroupDm(props.channelId))
      return props.device === "desktop" ? global.mpdmDesktop : global.mpdmMobile;
    return global[props.device];
  };
  const current = () => prefs.channelNotify(props.channelId)[props.device] ?? fallback();

  return (
    <div class="notification-settings-field">
      <div class="notification-settings-label">{props.label}</div>
      <SegmentedControl>
        <For each={LEVELS}>
          {(level) => (
            <button
              class={["segmented-control-btn", { active: current() === level.value }]}
              disabled={prefs.isNotifyPending(props.channelId, props.device)}
              onClick={() => prefs.setChannelNotify(props.channelId, props.device, level.value)}
              type="button"
            >
              {level.label}
            </button>
          )}
        </For>
      </SegmentedControl>
    </div>
  );
}

function SwitchField(props: {
  checked: boolean;
  disabled: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div class="flex-between">
      <div class="notification-settings-label">{props.label}</div>
      <Switch checked={props.checked} disabled={props.disabled} onChange={props.onChange} />
    </div>
  );
}

export default function NotificationSettings(props: {
  channelId: ChannelId;
  onClose: () => void;
  title: string;
}) {
  const notify = () => prefs.channelNotify(props.channelId);

  return (
    <Modal ariaLabel="Notification settings" class="notification-settings" onClose={props.onClose}>
      <ModalHeader onClose={props.onClose} title={props.title} />
      <div class="notification-settings-body">
        <SwitchField
          checked={!!notify().muted}
          disabled={prefs.isNotifyPending(props.channelId, "muted")}
          label="Mute"
          onChange={() => prefs.toggleMuteChannel(props.channelId)}
        />
        <LevelField channelId={props.channelId} device="desktop" label="Desktop" />
        <LevelField channelId={props.channelId} device="mobile" label="Mobile" />
        <Show when={!dms.isGroupDm(props.channelId)}>
          <SwitchField
            checked={!!notify().suppressAtChannel}
            disabled={prefs.isNotifyPending(props.channelId, "suppressAtChannel")}
            label="Mute @channel and @here"
            onChange={(checked) =>
              prefs.setChannelNotify(props.channelId, "suppressAtChannel", checked)
            }
          />
        </Show>
      </div>
    </Modal>
  );
}
