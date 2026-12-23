import { service } from "@slock/core/solid";
import { Icon, IconButton, Menu } from "@slock/ui";
import { createSignal, Show } from "solid-js";
import type { DeviceKind } from "../call/devices";
import "./Controls.css";
import { DeviceList } from "./deviceMenus";
import type { Lobby } from "./lobby";
import VideoView from "./VideoView";

const huddles = service("huddles");

function DevicePicker(props: { devices: MediaDeviceInfo[]; kind: DeviceKind }) {
  const [open, setOpen] = createSignal(false);
  const chosen = () =>
    props.devices.find(
      ({ deviceId, kind }) =>
        kind === props.kind && deviceId === huddles.preferences.deviceId(props.kind),
    );
  return (
    <Menu
      class="huddle-peek-picker grow"
      onClose={() => setOpen(false)}
      open={open()}
      panelClass="menu-panel huddle-device-menu"
      trigger={
        <button
          class="huddle-device-picker btn-reset flex-align-center gap-xs"
          onClick={() => setOpen(!open())}
          type="button"
        >
          <span class="truncate grow">{chosen()?.label || "System default"}</span>
          <Icon name="caret-down" size={12} />
        </button>
      }
    >
      <DeviceList devices={props.devices} kind={props.kind} />
    </Menu>
  );
}

export default function HuddlePeekDevices(props: { devices: MediaDeviceInfo[]; lobby: Lobby }) {
  const { lobby } = props;
  return (
    <div class="huddle-peek-devices flex-col">
      <div class="flex-align-center gap-sm">
        <IconButton
          class={["huddle-control", { "huddle-control-off": lobby.muted() }]}
          icon={lobby.muted() ? "microphone-off-filled" : "microphone-filled"}
          onClick={lobby.toggleMicrophone}
          size="md"
        />
        <div class="huddle-peek-picker flex-col grow">
          <DevicePicker devices={props.devices} kind="audioinput" />
          <div class={["huddle-meter", { muted: lobby.muted() }]}>
            <div class="huddle-meter-fill" style={{ width: `${lobby.level() * 100}%` }} />
          </div>
        </div>
      </div>
      <div class="flex-align-center gap-sm">
        <IconButton
          active={lobby.camera()}
          class="huddle-control"
          icon={lobby.camera() ? "video-filled" : "video-off"}
          onClick={lobby.toggleCamera}
          size="md"
        />
        <DevicePicker devices={props.devices} kind="videoinput" />
      </div>
      <Show when={lobby.preview()}>
        {(stream) => (
          <div class="huddle-peek-preview">
            <VideoView contain={false} mirrored stream={stream()} />
          </div>
        )}
      </Show>
      <div class="flex-align-center gap-sm">
        <span class="icon-btn md text-muted">
          <Icon name="sound" size={16} />
        </span>
        <DevicePicker devices={props.devices} kind="audiooutput" />
      </div>
    </div>
  );
}
