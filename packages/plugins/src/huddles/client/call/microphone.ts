import { errorMessage } from "@slock/core";
import { createSignal } from "solid-js";
import { createSilence, openMicrophone } from "./devices";
import { watchMutedSpeech } from "./mutedSpeech";

type Source = { real: boolean; release: () => void; track: MediaStreamTrack };

export function createMicrophone(deps: {
  deviceId: () => string;
  noiseSuppression: () => boolean;
  onLost: () => void;
  onMutedSpeech: () => void;
  onProblem: (message: string) => void;
}) {
  const [available, setAvailable] = createSignal(true);
  let source: Source | undefined;
  let stopWatching: (() => void) | undefined;
  let muted = false;
  let opens = 0;

  function applyMuted() {
    stopWatching?.();
    stopWatching = undefined;
    if (!source) return;
    source.track.enabled = !muted;
    if (muted && source.real) stopWatching = watchMutedSpeech(source.track, deps.onMutedSpeech);
  }

  function replace(next: Source | undefined) {
    source?.release();
    source = next;
    applyMuted();
  }

  // Without a microphone you still join and listen, Chime just needs a track that sends silence
  async function openOrSilence(): Promise<Source> {
    try {
      const track = await openMicrophone(deps.deviceId(), deps.noiseSuppression());
      return { real: true, release: () => track.stop(), track };
    } catch (error) {
      deps.onProblem(errorMessage(error));
      const silence = createSilence();
      return { real: false, release: silence.close, track: silence.track };
    }
  }

  return {
    available,
    close() {
      opens++;
      replace(undefined);
    },
    async open(): Promise<MediaStreamTrack> {
      const ticket = ++opens;
      const next = await openOrSilence();
      if (ticket !== opens) {
        next.release();
        return next.track;
      }
      setAvailable(next.real);
      next.track.addEventListener("ended", () => {
        if (source === next) deps.onLost();
      });
      replace(next);
      return next.track;
    },
    track: () => source?.track,
    setMuted(next: boolean) {
      muted = next;
      applyMuted();
    },
  };
}
