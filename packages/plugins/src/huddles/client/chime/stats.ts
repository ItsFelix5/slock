export type Quality = "good" | "fair" | "poor";

export interface StatsEntry {
  availableOutgoingBitrate?: number;
  bytesReceived?: number;
  bytesSent?: number;
  concealedSamples?: number;
  currentRoundTripTime?: number;
  jitter?: number;
  kind?: string;
  nominated?: boolean;
  packetsLost?: number;
  packetsReceived?: number;
  packetsSent?: number;
  roundTripTime?: number;
  silentConcealedSamples?: number;
  totalSamplesReceived?: number;
  type: string;
}

export type StatsReport = ReadonlyMap<string, StatsEntry>;

export interface LinkStats {
  availableUpKbps: number;
  concealed: number;
  downKbps: number;
  downLoss: number;
  jitterMs: number;
  rttMs: number;
  upKbps: number;
  upLoss: number;
}

interface Snapshot {
  at: number;
  availableUpKbps: number;
  bytesIn: number;
  bytesOut: number;
  concealed: number;
  jitterMs: number;
  lostIn: number;
  lostOut: number;
  packetsIn: number;
  packetsOut: number;
  rttMs: number;
  samples: number;
}

const WINDOW = 6;

function readSnapshot(report: StatsReport, at: number): Snapshot {
  const snapshot: Snapshot = {
    at,
    availableUpKbps: 0,
    bytesIn: 0,
    bytesOut: 0,
    concealed: 0,
    jitterMs: 0,
    lostIn: 0,
    lostOut: 0,
    packetsIn: 0,
    packetsOut: 0,
    rttMs: 0,
    samples: 0,
  };
  for (const entry of report.values()) {
    const audio = entry.kind === "audio";
    if (entry.type === "inbound-rtp") {
      snapshot.bytesIn += entry.bytesReceived ?? 0;
      if (!audio) continue;
      snapshot.packetsIn += entry.packetsReceived ?? 0;
      snapshot.lostIn += entry.packetsLost ?? 0;
      snapshot.jitterMs = (entry.jitter ?? 0) * 1000;
      snapshot.concealed += (entry.concealedSamples ?? 0) - (entry.silentConcealedSamples ?? 0);
      snapshot.samples += entry.totalSamplesReceived ?? 0;
    } else if (entry.type === "outbound-rtp") {
      snapshot.bytesOut += entry.bytesSent ?? 0;
      if (audio) snapshot.packetsOut += entry.packetsSent ?? 0;
    } else if (entry.type === "remote-inbound-rtp" && audio) {
      snapshot.lostOut += entry.packetsLost ?? 0;
      snapshot.rttMs ||= (entry.roundTripTime ?? 0) * 1000;
    } else if (entry.type === "candidate-pair" && entry.nominated) {
      snapshot.availableUpKbps = (entry.availableOutgoingBitrate ?? 0) / 1000;
      if (entry.currentRoundTripTime) snapshot.rttMs = entry.currentRoundTripTime * 1000;
    }
  }
  return snapshot;
}

const share = (lost: number, total: number) =>
  total > 0 ? Math.min(1, Math.max(0, lost) / total) : 0;

function measure(from: Snapshot, to: Snapshot): LinkStats {
  const seconds = Math.max((to.at - from.at) / 1000, 0.001);
  const kbps = (bytes: number) => (bytes * 8) / 1000 / seconds;
  const samples = to.samples - from.samples;
  const lostIn = to.lostIn - from.lostIn;
  return {
    availableUpKbps: to.availableUpKbps,
    concealed: samples > 0 ? Math.max(0, to.concealed - from.concealed) / samples : 0,
    downKbps: kbps(to.bytesIn - from.bytesIn),
    downLoss: share(lostIn, to.packetsIn - from.packetsIn + lostIn),
    jitterMs: to.jitterMs,
    rttMs: to.rttMs,
    upKbps: kbps(to.bytesOut - from.bytesOut),
    upLoss: share(to.lostOut - from.lostOut, to.packetsOut - from.packetsOut),
  };
}

export function gradeLink({ concealed, downLoss, jitterMs, rttMs, upLoss }: LinkStats): Quality {
  const loss = Math.max(downLoss, upLoss);
  if (loss >= 0.1 || rttMs >= 500 || concealed >= 0.15) return "poor";
  if (loss >= 0.03 || rttMs >= 250 || concealed >= 0.05 || jitterMs >= 50) return "fair";
  return "good";
}

export function createLinkMonitor() {
  const ring: Snapshot[] = [];
  let heardAt = 0;
  return {
    push(report: StatsReport, at: number): LinkStats | undefined {
      const next = readSnapshot(report, at);
      const last = ring.at(-1);
      if (!last || next.packetsIn > last.packetsIn) heardAt = at;
      ring.push(next);
      if (ring.length > WINDOW) ring.shift();
      const [first] = ring;
      return first && first !== next ? measure(first, next) : undefined;
    },
    silentMs: (at: number) => at - heardAt,
  };
}
