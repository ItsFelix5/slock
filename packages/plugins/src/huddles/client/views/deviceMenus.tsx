import { service } from "@slock/core/solid";
import { Icon, IconButton, Menu, MenuItem, Slider } from "@slock/ui";
import type { JSX } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import { type DeviceKind, listDevices } from "../call/devices";

const huddles = service("huddles");

function DeviceItem(props: { checked: boolean; label: string; onClick: () => void }) {
  return (
    <MenuItem onClick={() => props.onClick()}>
      <span class="truncate">{props.label}</span>
      <Show when={props.checked}>
        <Icon class="menu-item-check" name="check" size={14} />
      </Show>
    </MenuItem>
  );
}

export function DeviceList(props: {
  devices: MediaDeviceInfo[];
  kind: DeviceKind;
  title?: string;
}) {
  const current = () => huddles.preferences.deviceId(props.kind);
  const listed = () => props.devices.filter((device) => device.kind === props.kind);
  return (
    <>
      <Show when={props.title}>
        <span class="huddle-menu-title field-label">{props.title}</span>
      </Show>
      <DeviceItem
        checked={!listed().some((device) => device.deviceId === current())}
        label="System default"
        onClick={() => void huddles.call.chooseDevice(props.kind, "")}
      />
      <For each={listed().filter(({ deviceId }) => deviceId !== "default")}>
        {(device) => (
          <DeviceItem
            checked={device.deviceId === current()}
            label={device.label || "Unnamed device"}
            onClick={() => void huddles.call.chooseDevice(props.kind, device.deviceId)}
          />
        )}
      </For>
    </>
  );
}

function DeviceMenu(props: {
  children: (devices: MediaDeviceInfo[]) => JSX.Element;
  kinds: DeviceKind[];
}) {
  const [devices, setDevices] = createSignal<MediaDeviceInfo[]>();
  const toggle = async () => {
    if (devices()) return setDevices(undefined);
    setDevices((await Promise.all(props.kinds.map(listDevices))).flat());
  };
  return (
    <Menu
      onClose={() => setDevices(undefined)}
      open={!!devices()}
      panelClass="menu-panel huddle-device-menu"
      placement="top"
      trigger={
        <IconButton
          class="huddle-control-caret"
          icon="caret-up"
          iconSize={12}
          onClick={() => void toggle()}
        />
      }
    >
      <Show when={devices()}>{(found) => props.children(found())}</Show>
    </Menu>
  );
}

export function AudioMenu() {
  const { preferences } = huddles;
  return (
    <DeviceMenu kinds={["audioinput", "audiooutput"]}>
      {(devices) => (
        <>
          <DeviceList devices={devices} kind="audioinput" title="Microphone" />
          <DeviceItem
            checked={preferences.noiseSuppression()}
            label="Noise suppression"
            onClick={() => huddles.call.setNoiseSuppression(!preferences.noiseSuppression())}
          />
          <div class="divider" />
          <DeviceList devices={devices} kind="audiooutput" title="Speaker" />
          <div class="huddle-menu-volume flex-align-center gap-sm">
            <Icon name="sound" size={14} />
            <Slider
              ariaLabel="Volume"
              max={1}
              min={0}
              onChange={huddles.call.setVolume}
              value={preferences.volume()}
            />
          </div>
        </>
      )}
    </DeviceMenu>
  );
}

export function CameraMenu() {
  return (
    <DeviceMenu kinds={["videoinput"]}>
      {(devices) => <DeviceList devices={devices} kind="videoinput" title="Camera" />}
    </DeviceMenu>
  );
}
