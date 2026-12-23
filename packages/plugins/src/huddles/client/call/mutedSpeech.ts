import { watchLevel } from "./audioLevel";

const SAMPLE_MS = 200;
const LOUD_RMS = 0.04;
const LOUD_SAMPLES = 4;

export function watchMutedSpeech(microphone: MediaStreamTrack, onSpeech: () => void): () => void {
  // The sent track is disabled while muted and reads as silence, so listen on a clone
  const track = microphone.clone();
  track.enabled = true;
  let loud = 0;
  const stop = watchLevel(
    track,
    (rms) => {
      loud = rms > LOUD_RMS ? loud + 1 : 0;
      if (loud === LOUD_SAMPLES) onSpeech();
    },
    SAMPLE_MS,
  );
  return () => {
    stop();
    track.stop();
  };
}
