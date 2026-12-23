import { service } from "@slock/core/solid";
import type { Peer } from "./peer";
import { createLinkMonitor, gradeLink, type Quality } from "./stats";

const env = service("env");

const SAMPLE_MS = 1000;
const STALL_MS = 15_000;
const RECOVER_SAMPLES = 5;
const RANK: Record<Quality, number> = { fair: 1, good: 0, poor: 2 };
const JITTER_TARGET_MS: Record<Quality, number | null> = { fair: 80, good: null, poor: 160 };

export function watchLink(
  peer: Pick<Peer, "setJitterTarget" | "stats">,
  handlers: { onQuality(quality: Quality): void; onStalled(): void },
) {
  const monitor = createLinkMonitor();
  let quality: Quality = "good";
  let better = 0;
  let stopped = false;

  function settle(graded: Quality) {
    if (graded === quality) {
      better = 0;
      return;
    }
    if (RANK[graded] < RANK[quality] && ++better < RECOVER_SAMPLES) return;
    better = 0;
    quality = graded;
    peer.setJitterTarget(JITTER_TARGET_MS[graded]);
    handlers.onQuality(graded);
  }

  async function sample() {
    const report = await peer.stats().catch(() => undefined);
    if (stopped || !report) return;
    const at = env.now();
    const link = monitor.push(report, at);
    if (monitor.silentMs(at) >= STALL_MS) return handlers.onStalled();
    if (link) settle(gradeLink(link));
  }

  const timer = env.setInterval(() => void sample(), SAMPLE_MS);
  return () => {
    stopped = true;
    env.clearInterval(timer);
  };
}
