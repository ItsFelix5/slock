import { describe, expect, test } from "bun:test";
import type { VideoSource } from "../../../../packages/plugins/src/huddles/client/chime/frames";
import {
  asUnifiedPlan,
  videoSections,
  withoutReflexiveCandidates,
} from "../../../../packages/plugins/src/huddles/client/chime/sdp";
import {
  isSubscribed,
  receiveKbps,
  wantedSources,
} from "../../../../packages/plugins/src/huddles/client/chime/videoPlan";

const source = (attendeeId: string, groupId: number, streamId: number, maxKbps = 600) =>
  ({ attendeeId, externalUserId: "", groupId, maxKbps, streamId }) satisfies VideoSource;

describe("wanted video", () => {
  test("skips your own camera and your own screen", () => {
    const sources = [source("me", 1, 1), source("me#content", 2, 2), source("ana", 3, 3)];
    expect(wantedSources(sources, "me", 25).map((item) => item.attendeeId)).toEqual(["ana"]);
  });

  test("takes the sharpest layer of the newest group", () => {
    const sources = [
      source("ana", 3, 30, 1400),
      source("ana", 8, 80, 300),
      source("ana", 8, 81, 900),
    ];
    expect(wantedSources(sources, "me", 25).map((item) => item.streamId)).toEqual([81]);
  });

  test("screens come first so the limit never drops them", () => {
    const sources = [source("ana", 1, 1), source("bo", 2, 2), source("bo#content", 3, 3)];
    expect(wantedSources(sources, "me", 2).map((item) => item.attendeeId)).toEqual([
      "bo#content",
      "ana",
    ]);
  });

  test("a vanished layer asks for a new subscription, a new layer alone does not", () => {
    const current = [source("ana", 1, 10)];
    const sharper = [source("ana", 1, 10), source("ana", 1, 11, 1400)];
    expect(isSubscribed(wantedSources(sharper, "me", 0), current, sharper)).toBe(true);
    const replaced = [source("ana", 1, 11, 1400)];
    expect(isSubscribed(wantedSources(replaced, "me", 0), current, replaced)).toBe(false);
    expect(isSubscribed([], current, [])).toBe(false);
  });

  test("bigger tiles ask for more bits", () => {
    expect([100, 300, 700, 1080].map(receiveKbps)).toEqual([300, 600, 1500, 10_000]);
  });
});

const SDP = [
  "v=0",
  "o=- 1 2 IN IP4 127.0.0.1",
  "m=audio 9 UDP/TLS/RTP/SAVPF 111",
  "a=mid:0",
  "a=sendrecv",
  "m=video 9 UDP/TLS/RTP/SAVPF 96",
  "a=mid:1",
  "a=inactive",
  "m=video 9 UDP/TLS/RTP/SAVPF 96",
  "a=mid:2",
  "a=recvonly",
  "",
].join("\r\n");

describe("sdp", () => {
  test("lists video sections in order with whether they receive", () => {
    expect(videoSections(SDP)).toEqual([
      { mid: "1", receives: false },
      { mid: "2", receives: true },
    ]);
  });

  test("marks the origin as unified plan once", () => {
    const marked = asUnifiedPlan(SDP);
    expect(marked).toContain("o=mozilla-chrome 1 2");
    expect(asUnifiedPlan(marked)).toBe(marked);
  });

  test("drops only reflexive candidates", () => {
    const host = "a=candidate:1 1 udp 1 10.0.0.1 1 typ host\r\n";
    const reflexive = "a=candidate:2 1 udp 1 1.1.1.1 1 typ srflx raddr 0.0.0.0 rport 0\r\n";
    expect(withoutReflexiveCandidates(host + reflexive + host)).toBe(host + host);
  });
});
