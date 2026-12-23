import { describe, expect, test } from "bun:test";
import type { Huddle } from "@slock/types";
import { flush } from "solid-js";
import { createRooms } from "../../../../packages/plugins/src/huddles/client/rooms";
import { mapHuddle } from "../../../../packages/slack/src/map/huddles";
import { inRoot } from "../../../support/core";
import { ch, stamp, uid } from "../../../support/slack";

const CHANNEL = ch("C1");

const huddle = (change: Partial<Huddle> = {}): Huddle => ({
  ...mapHuddle({ id: "R1", participants: ["U1"] }),
  ...change,
});

function rooms() {
  const { value } = inRoot(createRooms);
  return {
    ...value,
    apply(change?: Partial<Huddle>) {
      value.update(CHANNEL, huddle(change));
      flush();
      return value.in(CHANNEL)?.participantIds;
    },
  };
}

describe("live huddles", () => {
  test("a room is live once someone is in it", () => {
    const { apply } = rooms();
    expect(apply({ participantIds: [] })).toBeUndefined();
    expect(apply()).toEqual([uid("U1")]);
    expect(apply({ participantIds: [] })).toBeUndefined();
  });

  test("a late update can't bring an ended huddle back", () => {
    const { apply } = rooms();
    apply();
    expect(apply({ ended: true })).toBeUndefined();
    expect(apply()).toBeUndefined();
  });

  test("an old room ending leaves the channel's new huddle alone", () => {
    const { apply } = rooms();
    apply({ id: "R2" });
    expect(apply({ ended: true, id: "R1" })).toEqual([uid("U1")]);
  });

  test("finds the channel someone is huddling in", () => {
    const { apply, channelOf } = rooms();
    apply();
    expect(channelOf(uid("U1"))).toBe(CHANNEL);
    expect(channelOf(uid("U2"))).toBeUndefined();
  });
});

describe("room mapping", () => {
  test("reads times in ms, the thread and who is still ringing", () => {
    expect(
      mapHuddle({
        canvas_thread_ts: "5.5",
        date_start: 10,
        id: "R1",
        last_invite_status_by_user: { U2: "pending", U3: "declined" },
        thread_root_ts: "0000000000.000000",
      }),
    ).toMatchObject({ ringingIds: [uid("U2")], startedAt: 10_000, threadTs: stamp("5.5") });
  });
});
