import { describe, expect, test } from "bun:test";
import {
  decodeCaptions,
  mergeCaptions,
} from "../../../../packages/plugins/src/huddles/client/call/captions";
import {
  decodeAwareness,
  decodePeerMessage,
  muteRequestMessage,
  reactionMessage,
  stickerMessage,
} from "../../../../packages/plugins/src/huddles/client/call/peerMessages";
import {
  createPeopleTracker,
  userOfExternalId,
} from "../../../../packages/plugins/src/huddles/client/call/people";
import { nested, text, uint } from "../../../../packages/plugins/src/huddles/client/chime/protobuf";
import { uid } from "../../../support/slack";

const stream = (streamId: number, attendeeId = "", muted?: boolean) => ({
  attendeeId,
  externalUserId: attendeeId && `T1-R1-U${attendeeId.toUpperCase()}`,
  muted,
  streamId,
});

describe("people", () => {
  test("finds the Slack user in Chime's external id", () => {
    expect(userOfExternalId("E0C5-R0ABC-U0ANA")).toBe(uid("U0ANA"));
    expect(userOfExternalId("nobody")).toBeUndefined();
  });

  test("tracks joining, muting and leaving by stream", () => {
    const tracker = createPeopleTracker(() => 1000);
    expect(tracker.streams([stream(1, "ana", false)])).toMatchObject([{ muted: false }]);
    expect(tracker.streams([stream(1, "", true)])).toMatchObject([{ muted: true }]);
    expect(tracker.streams([stream(1)])).toEqual([]);
  });

  test("a screen share is not another person", () => {
    const tracker = createPeopleTracker(() => 1000);
    expect(tracker.streams([stream(1, "ana"), stream(2, "ana#content")])).toHaveLength(1);
  });

  test("a dead signal marks someone weak until it comes back", () => {
    const tracker = createPeopleTracker(() => 1000);
    tracker.streams([stream(1, "ana", false)]);
    const signal = (signalStrength: number | undefined) =>
      tracker.levels([{ muted: undefined, signalStrength, streamId: 1, volume: undefined }])[0]
        ?.weak;
    expect(signal(0)).toBe(true);
    expect(signal(undefined)).toBe(true);
    expect(signal(2)).toBe(false);
  });

  test("speaking holds through short gaps and ends on mute", () => {
    let now = 1000;
    const tracker = createPeopleTracker(() => now);
    tracker.streams([stream(1, "ana", false)]);
    const level = (volume: number | undefined, muted?: boolean) =>
      tracker.levels([{ muted, signalStrength: undefined, streamId: 1, volume }])[0]?.speaking;
    expect(level(60)).toBe(false);
    expect(level(20)).toBe(true);
    now += 300;
    expect(level(60)).toBe(true);
    now += 600;
    expect(level(60)).toBe(false);
    expect(level(20, true)).toBe(false);
  });
});

describe("peer messages", () => {
  test("reactions and mute requests read back", () => {
    expect(decodePeerMessage(reactionMessage("me", "tada"))).toEqual({
      emoji: "tada",
      type: "reaction",
    });
    expect(decodePeerMessage(muteRequestMessage("me", "ana"))).toEqual({
      attendeeId: "ana",
      type: "muteRequest",
    });
  });

  test("an empty broadcast takes the sticker off", () => {
    const self = { roomId: "R1", userId: uid("U1") };
    expect(decodeAwareness(stickerMessage(self, { at: 5, emoji: "coffee" }))).toEqual({
      ...self,
      emoji: "coffee",
      type: "sticker",
    });
    expect(decodeAwareness(stickerMessage(self, undefined))).toMatchObject({ emoji: undefined });
  });
});

const WORD = 1;
const PUNCTUATION = 2;

const item = (content: string, user: string, type = WORD) =>
  nested(1, text(1, content), text(4, `T1-R1-${user}`), uint(6, type));
const transcript = (resultId: string, ...items: Uint8Array[]) =>
  nested(1, nested(2, nested(1, nested(1, ...items), text(5, resultId))));

describe("captions", () => {
  test("joins words, hugs punctuation and splits speakers", () => {
    const lines = decodeCaptions(
      transcript(
        "a",
        item("hi", "U1"),
        item("there", "U1"),
        item(".", "U1", PUNCTUATION),
        item("hey", "U2"),
      ),
      5,
    );
    expect(lines.map((line) => [line.userId, line.text])).toEqual([
      [uid("U1"), "hi there."],
      [uid("U2"), "hey"],
    ]);
  });

  test("a refined result replaces its draft in place", () => {
    const line = (id: string, content: string) => ({ at: 0, id, text: content, userId: uid("U1") });
    const drafts = [line("a:0", "hel"), line("b:0", "next")];
    const merged = mergeCaptions(drafts, [line("a:0", "hello"), line("a:1", "you")]);
    expect(merged.map((entry) => entry.text)).toEqual(["hello", "you", "next"]);
  });
});
