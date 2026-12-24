import { errorMessage } from "@slock/core";
import { service } from "@slock/core/solid";
import { createEffect, createSignal } from "solid-js";
import { watchLevel } from "../call/audioLevel";
import { openCamera, openMicrophone } from "../call/devices";

const huddles = service("huddles");

const METER_MS = 60;
const METER_DECAY = 0.7;
const METER_GAIN = 1.8;

const meterLevel = (rms: number) => Math.min(1, Math.sqrt(rms) * METER_GAIN);

export function createMicLevel(enabled: () => boolean, onFailed: (message: string) => void) {
  const { preferences } = huddles;
  const [level, setLevel] = createSignal(0, { ownedWrite: true });
  createEffect(
    () =>
      enabled()
        ? {
            deviceId: preferences.deviceId("audioinput"),
            noiseSuppression: preferences.noiseSuppression(),
          }
        : undefined,
    (source) => {
      if (!source) return;
      let closed = false;
      let stop: (() => void) | undefined;
      void openMicrophone(source.deviceId, source.noiseSuppression).then(
        (track) => {
          if (closed) return track.stop();
          const watching = watchLevel(
            track,
            (rms) => setLevel((previous) => Math.max(meterLevel(rms), previous * METER_DECAY)),
            METER_MS,
          );
          stop = () => {
            watching();
            track.stop();
          };
        },
        (error) => onFailed(errorMessage(error, "Couldn't start the microphone")),
      );
      return () => {
        closed = true;
        stop?.();
        setLevel(0);
      };
    },
  );
  return level;
}

export function createCameraPreview(enabled: () => boolean, onFailed: (message: string) => void) {
  const [stream, setStream] = createSignal<MediaStream | undefined>(undefined, {
    ownedWrite: true,
  });
  createEffect(
    () => (enabled() ? { deviceId: huddles.preferences.deviceId("videoinput") } : undefined),
    (source) => {
      if (!source) return;
      let closed = false;
      let opened: MediaStreamTrack | undefined;
      void openCamera(source.deviceId).then(
        (track) => {
          if (closed) return track.stop();
          opened = track;
          setStream(new MediaStream([track]));
        },
        (error) => onFailed(errorMessage(error, "Couldn't start the camera")),
      );
      return () => {
        closed = true;
        opened?.stop();
        setStream(undefined);
      };
    },
  );
  return stream;
}
