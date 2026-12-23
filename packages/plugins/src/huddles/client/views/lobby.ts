import { service } from "@slock/core/solid";
import type { ChannelId } from "@slock/types";
import { createSignal } from "solid-js";
import { type DeviceKind, listDevices } from "../call/devices";
import { createCameraPreview, createMicLevel } from "./deviceCheck";

const huddles = service("huddles");

const KINDS: DeviceKind[] = ["audioinput", "audiooutput", "videoinput"];

export function createLobby(channelId: ChannelId) {
  const { call } = huddles;
  const joined = () => call.active()?.channelId === channelId;
  const [devices, setDevices] = createSignal<MediaDeviceInfo[] | undefined>(undefined, {
    ownedWrite: true,
  });
  const [wantsMuted, setWantsMuted] = createSignal(() => huddles.joinsMuted(channelId));
  const [wantsCamera, setWantsCamera] = createSignal(false, { ownedWrite: true });

  void Promise.all(KINDS.map(listDevices)).then(
    (found) => setDevices(found.flat()),
    () => {},
  );

  // Device names only appear once the browser has granted access, so this never prompts
  const granted = () => !!devices()?.some(({ kind, label }) => kind === "audioinput" && label);
  const muted = () => (joined() ? call.muted() || !call.microphoneAvailable() : wantsMuted());

  return {
    camera: () => (joined() ? call.cameraOn() : wantsCamera()),
    choices: () => ({ camera: wantsCamera(), muted: wantsMuted() }),
    devices,
    level: createMicLevel(() => joined() || granted()),
    muted,
    preview: createCameraPreview(
      () => !joined() && wantsCamera(),
      (message) => {
        huddles.problem(message);
        setWantsCamera(false);
      },
    ),
    toggleCamera: () => (joined() ? void call.toggleCamera() : setWantsCamera(!wantsCamera())),
    toggleMicrophone: () => (joined() ? call.setMuted(!muted()) : setWantsMuted(!wantsMuted())),
  };
}

export type Lobby = ReturnType<typeof createLobby>;
