import { createLocalPref } from "@slock/plugins/slack/client/api/localPref";
import type { DeviceKind } from "./call/devices";

export function createPreferences() {
  const [microphoneId, setMicrophoneId] = createLocalPref("huddles.microphone", "");
  const [speakerId, setSpeakerId] = createLocalPref("huddles.speaker", "");
  const [cameraId, setCameraId] = createLocalPref("huddles.camera", "");
  const [noiseSuppression, setNoiseSuppression] = createLocalPref(
    "huddles.noise-suppression",
    true,
  );
  const [volume, setVolume] = createLocalPref("huddles.volume", 1);
  const devices = {
    audioinput: { id: microphoneId, set: setMicrophoneId },
    audiooutput: { id: speakerId, set: setSpeakerId },
    videoinput: { id: cameraId, set: setCameraId },
  };
  return {
    deviceId: (kind: DeviceKind) => devices[kind].id(),
    noiseSuppression,
    setDeviceId: (kind: DeviceKind, id: string) => devices[kind].set(id),
    setNoiseSuppression,
    setVolume,
    volume,
  };
}

export type Preferences = ReturnType<typeof createPreferences>;
