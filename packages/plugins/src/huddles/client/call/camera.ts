import { errorMessage } from "@slock/core";
import { createSignal } from "solid-js";
import type { SentVideo } from "../chime/frames";
import { cameraVideo } from "../chime/videoPlan";
import { openCamera } from "./devices";

export function createCamera(deps: {
  deviceId: () => string;
  onProblem: (message: string) => void;
  send: (video: (SentVideo & { track: MediaStreamTrack }) | undefined) => Promise<void> | undefined;
}) {
  const [stream, setStream] = createSignal<MediaStream>();
  let track: MediaStreamTrack | undefined;
  let otherCameras = 0;
  let opens = 0;
  let opening = false;

  function show(next: MediaStreamTrack | undefined) {
    track?.stop();
    track = next;
    setStream(next && new MediaStream([next]));
  }

  async function start() {
    if (opening) return;
    opening = true;
    const ticket = ++opens;
    try {
      const opened = await openCamera(deps.deviceId());
      if (ticket !== opens) return opened.stop();
      show(opened);
      opened.addEventListener("ended", () => {
        if (track === opened) void stop();
      });
      await deps.send({ ...cameraVideo(otherCameras), track: opened });
    } catch (error) {
      deps.onProblem(errorMessage(error));
    } finally {
      opening = false;
    }
  }

  async function stop() {
    show(undefined);
    await deps.send(undefined);
  }

  return {
    close() {
      opens++;
      show(undefined);
    },
    async reopen() {
      if (track) await start();
    },
    setOtherCameras(count: number) {
      const resize = cameraVideo(count).kbps !== cameraVideo(otherCameras).kbps;
      otherCameras = count;
      if (resize && track) void deps.send({ ...cameraVideo(count), track });
    },
    stream,
    toggle: () => (track ? stop() : start()),
  };
}
