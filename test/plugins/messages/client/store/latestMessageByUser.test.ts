import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { UserId } from "@slock/types";
import { createEffect, createRoot, flush } from "solid-js";
import { ch, uid } from "../../../../support/slack";
import { message, slackTs } from "../messageFixture";
import { createStoreHarness, type StoreHarness } from "./storeHarness";

const C1 = ch("C1");
const C2 = ch("C2");
const ALICE = uid("UALICE");
const BOB = uid("UBOB");

let h: StoreHarness;

beforeEach(async () => {
  h = await createStoreHarness();
});

afterEach(() => h.dispose());

const ms = (seconds: number) => seconds * 1000;
const latest = (userId: UserId) => {
  flush();
  return h.store.latestMessageTsMsByUser(userId);
};
const post = (seconds: number, userId = ALICE) =>
  message(slackTs(seconds), { id: `m${seconds}`, userId });

describe("latest message time by user", () => {
  test("is the newest normal message across channels and threads", () => {
    h.store.updateChannelMessages(C1, () => [post(100), post(200, BOB)]);
    h.store.updateChannelMessages(C2, () => [post(300)]);
    h.store.updateThreadMessages(slackTs(50), () => [post(400)]);
    expect(latest(ALICE)).toBe(ms(400));
    expect(latest(BOB)).toBe(ms(200));
    expect(latest(uid("UNOBODY"))).toBeUndefined();
  });

  test("ignores deleted and system messages", () => {
    h.store.updateChannelMessages(C1, () => [
      post(100),
      { ...post(200), deleted: true },
      { ...post(300), kind: "system" },
    ]);
    expect(latest(ALICE)).toBe(ms(100));
  });

  test("follows live patches, deletions and removed messages", () => {
    h.store.updateChannelMessages(C1, () => [post(100), post(200)]);
    h.store.updateThreadMessages(slackTs(50), () => [post(300)]);
    expect(latest(ALICE)).toBe(ms(300));
    h.store.patchMessage(C1, slackTs(200), { deleted: true });
    h.store.removeMessage({ key: slackTs(50), store: "thread" }, slackTs(300));
    expect(latest(ALICE)).toBe(ms(100));
    h.store.removeMessage({ key: C1, store: "channel" }, slackTs(100));
    expect(latest(ALICE)).toBeUndefined();
  });

  test("a reader re-runs only when a list changes", () => {
    h.store.updateChannelMessages(C1, () => [post(100)]);
    const seen: (number | undefined)[] = [];
    createRoot(() => {
      createEffect(
        () => h.store.latestMessageTsMsByUser(ALICE),
        (latest) => {
          seen.push(latest);
        },
      );
    });
    flush();
    h.store.updateChannelMessages(C1, (list) => [...list, post(500)]);
    flush();
    expect(seen).toEqual([ms(100), ms(500)]);
  });
});
