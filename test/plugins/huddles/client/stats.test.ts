import { describe, expect, test } from "bun:test";
import {
  createLinkMonitor,
  gradeLink,
  type LinkStats,
  type StatsEntry,
  type StatsReport,
} from "../../../../packages/plugins/src/huddles/client/chime/stats";

const report = (entries: Record<string, StatsEntry>): StatsReport =>
  new Map(Object.entries(entries));

const inbound = (extra: Partial<StatsEntry>): StatsEntry => ({
  kind: "audio",
  type: "inbound-rtp",
  ...extra,
});

const calm: LinkStats = {
  availableUpKbps: 0,
  concealed: 0,
  downKbps: 0,
  downLoss: 0,
  jitterMs: 5,
  rttMs: 40,
  upKbps: 0,
  upLoss: 0,
};

describe("link monitor", () => {
  test("measures rates and loss across its window", () => {
    const monitor = createLinkMonitor();
    expect(monitor.push(report({ a: inbound({ bytesReceived: 0, packetsReceived: 0 }) }), 0)).toBe(
      undefined,
    );
    const link = monitor.push(
      report({
        a: inbound({ bytesReceived: 12_500, jitter: 0.02, packetsLost: 10, packetsReceived: 90 }),
        b: { bytesSent: 25_000, kind: "audio", packetsSent: 100, type: "outbound-rtp" },
        c: { kind: "audio", packetsLost: 5, roundTripTime: 0.12, type: "remote-inbound-rtp" },
        d: {
          availableOutgoingBitrate: 800_000,
          currentRoundTripTime: 0.05,
          nominated: true,
          type: "candidate-pair",
        },
      }),
      1000,
    );
    expect(link).toEqual({
      availableUpKbps: 800,
      concealed: 0,
      downKbps: 100,
      downLoss: 0.1,
      jitterMs: 20,
      rttMs: 50,
      upKbps: 200,
      upLoss: 0.05,
    });
  });

  test("ignores silence the decoder made up for muted speakers", () => {
    const monitor = createLinkMonitor();
    const samples = (concealed: number, silent: number, total: number) =>
      report({
        a: inbound({
          concealedSamples: concealed,
          silentConcealedSamples: silent,
          totalSamplesReceived: total,
        }),
      });
    monitor.push(samples(0, 0, 0), 0);
    expect(monitor.push(samples(4800, 4800, 48_000), 1000)?.concealed).toBe(0);
  });

  test("counts time since audio last arrived", () => {
    const monitor = createLinkMonitor();
    monitor.push(report({ a: inbound({ packetsReceived: 10 }) }), 1000);
    monitor.push(report({ a: inbound({ packetsReceived: 20 }) }), 2000);
    monitor.push(report({ a: inbound({ packetsReceived: 20 }) }), 9000);
    expect(monitor.silentMs(9000)).toBe(7000);
  });
});

describe("grading", () => {
  test.each([
    ["a clean link", calm, "good"],
    ["a little loss", { ...calm, downLoss: 0.04 }, "fair"],
    ["a slow round trip", { ...calm, rttMs: 300 }, "fair"],
    ["jitter", { ...calm, jitterMs: 60 }, "fair"],
    ["heavy loss", { ...calm, upLoss: 0.12 }, "poor"],
    ["a huge round trip", { ...calm, rttMs: 600 }, "poor"],
    ["lots of repaired audio", { ...calm, concealed: 0.2 }, "poor"],
  ] as const)("%s is %s", (_name, link, expected) => {
    expect(gradeLink(link)).toBe(expected);
  });
});
