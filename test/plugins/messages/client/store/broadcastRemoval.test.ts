import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { RawMessage } from "@slock/types";
import { ch, stamp } from "../../../../support/slack";
import { createStoreHarness, OTHER, type StoreHarness, settle } from "./storeHarness";

const C1 = ch("C1");

let h: StoreHarness;
let reply: RawMessage;

beforeEach(async () => {
  h = await createStoreHarness();
  h.open(C1);
  await settle();
  const parent = h.slack.say(C1, OTHER, "parent");
  h.deliver(h.slack.echo(C1, parent));
  h.openThreads({ channelId: C1, ts: stamp(parent.ts) });
  await settle();
  reply = h.slack.say(C1, OTHER, "also channel", {
    subtype: "thread_broadcast",
    threadTs: stamp(parent.ts),
  });
  h.deliver(h.slack.echo(C1, reply));
});

afterEach(() => h.dispose());

const channelTexts = () => h.messages(C1).map((m) => m.text);
const threadTexts = () => h.thread(stamp(reply.thread_ts ?? "")).map((m) => m.text);

describe("removing a reply from the channel", () => {
  test("leaves the channel and stays in the thread", async () => {
    expect(channelTexts()).toEqual(["parent", "also channel"]);
    await h.store.removeThreadReplyBroadcast(C1, stamp(reply.ts));
    expect(channelTexts()).toEqual(["parent"]);
    expect(threadTexts()).toEqual(["parent", "also channel"]);
    expect(h.thread(stamp(reply.thread_ts ?? "")).at(-1)?.isBroadcast).toBe(false);
    expect(h.slack.requests()).toContain(`DELETE /api/channels/${C1}/messages/${reply.ts}`);
  });

  test("comes back when the server refuses", async () => {
    h.slack.remove(C1, stamp(reply.ts));
    await h.store.removeThreadReplyBroadcast(C1, stamp(reply.ts));
    await settle();
    expect(channelTexts()).toEqual(["parent", "also channel"]);
    expect(h.thread(stamp(reply.thread_ts ?? "")).at(-1)?.isBroadcast).toBe(true);
  });

  test("follows another client doing it", () => {
    h.deliver({
      channel: C1,
      message: { text: reply.text, thread_ts: reply.thread_ts, ts: reply.ts, type: "message" },
      subtype: "message_changed",
      type: "message",
    });
    expect(channelTexts()).toEqual(["parent"]);
    expect(threadTexts()).toEqual(["parent", "also channel"]);
  });
});

describe("who can remove a broadcast", () => {
  test("only the author of a broadcast", () => {
    const broadcast = h.messages(C1).find((m) => m.isBroadcast);
    if (!broadcast) throw new Error("no broadcast message");
    expect(h.store.canRemoveBroadcast({ ...broadcast, userId: OTHER })).toBe(false);
    expect(h.store.canRemoveBroadcast({ ...broadcast, isBroadcast: false })).toBe(false);
  });
});
