import { service } from "@slock/core/solid";

const env = service("env");

export function watchLevel(
  track: MediaStreamTrack,
  onLevel: (rms: number) => void,
  intervalMs: number,
): () => void {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  context.createMediaStreamSource(new MediaStream([track])).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const timer = env.setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    onLevel(Math.sqrt(samples.reduce((sum, sample) => sum + sample ** 2, 0) / samples.length));
  }, intervalMs);
  return () => {
    env.clearInterval(timer);
    void context.close();
  };
}
