import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import type { SavedItem, SavedMessage, Ts } from "@slock/types";
import { flush } from "solid-js";
import { isSavedMessage } from "../../../../packages/plugins/src/later/client/savedItems";
import { inRoot } from "../../../support/core";
import { startQueryHost } from "../../../support/queryHost";
import { ch, stamp } from "../../../support/slack";
import { harness, observe, roots, settle } from "./harness";

const C1 = ch("C1");

const item = (ts: Ts, dateDue?: number): SavedMessage => ({ channelId: C1, dateDue, ts });

const messageTs = (items: SavedItem[]) => items.filter(isSavedMessage).map((i) => i.ts);

const dueByTs = (items: SavedItem[]) =>
  items.filter(isSavedMessage).map((i) => [String(i.ts), i.dateDue]);

async function loaded(initial: SavedItem[]) {
  const h = harness(initial);
  await h.later.ensureLaterLoaded();
  flush();
  return h;
}

let errors: ReturnType<typeof spyOn>;
beforeEach(async () => {
  errors = spyOn(console, "error").mockImplementation(() => undefined);
  await startQueryHost();
});
afterEach(() => {
  errors.mockRestore();
  for (const dispose of roots.splice(0)) dispose();
});

describe("createLaterSlice", () => {
  test("loads saved items", async () => {
    const { later } = await loaded([item(stamp("1.1")), item(stamp("2.2"))]);
    expect(messageTs(later.laterItems())).toEqual([stamp("1.1"), stamp("2.2")]);
  });

  test("resolves a saved message through the api", async () => {
    const { later } = await loaded([item(stamp("1.1"))]);
    const message = inRoot(() => later.createLaterMessage(() => item(stamp("1.1"))));
    roots.push(message.dispose);
    await settle();
    expect(message.value.state().data?.ts).toBe(stamp("1.1"));
  });

  test("toggle saves an unsaved message and unsaves a saved one", async () => {
    const { calls, later } = await loaded([item(stamp("1.1"))]);
    expect(await later.toggleSaveForLater(C1, stamp("2.2"))).toBe(true);
    expect(later.isSavedForLater(C1, stamp("2.2"))).toBe(true);
    expect(await later.toggleSaveForLater(C1, stamp("1.1"))).toBe(true);
    expect(later.isSavedForLater(C1, stamp("1.1"))).toBe(false);
    expect(calls).toEqual([
      ["toggleSaved", C1, stamp("2.2"), false],
      ["toggleSaved", C1, stamp("1.1"), true],
    ]);
  });

  test("a failed change rolls back and flashes", async () => {
    const h = await loaded([item(stamp("1.1"), 100), item(stamp("2.2"))]);
    h.fail(true);
    expect(await h.later.setReminder({ channelId: C1, ts: stamp("2.2") }, 500)).toBe(false);
    expect(await h.later.toggleSaveForLater(C1, stamp("3.3"))).toBe(false);
    expect(dueByTs(h.later.laterItems())).toEqual([
      ["1.1", 100],
      ["2.2", undefined],
    ]);
    expect(h.flashes).toHaveLength(2);
    expect(h.later.isSaveForLaterPending(C1, stamp("2.2"))).toBe(false);
  });

  test("a failure shows the change, then reverts once, and a retry works", async () => {
    const h = await loaded([item(stamp("1.1"))]);
    const seen = observe(() => messageTs(h.later.laterItems()).join(","));
    flush();
    h.failFor(stamp("2.2"));
    const rejected = h.later.toggleSaveForLater(C1, stamp("2.2"));
    flush();
    expect(await rejected).toBe(false);
    await settle();
    expect(seen).toEqual(["1.1", "1.1,2.2", "1.1"]);
    expect(h.later.isSaveForLaterPending(C1, stamp("2.2"))).toBe(false);
    h.fail(false);
    expect(h.later.toggleSaveForLater(C1, stamp("3.3"))).resolves.toBe(true);
    await settle();
    expect(seen.at(-1)).toBe("1.1,3.3");
  });

  test("a failed change does not undo another one in flight", async () => {
    const h = await loaded([item(stamp("1.1"))]);
    h.failFor(stamp("2.2"));
    const results = await Promise.all([
      h.later.toggleSaveForLater(C1, stamp("2.2")),
      h.later.toggleSaveForLater(C1, stamp("3.3")),
      h.later.setReminder({ channelId: C1, ts: stamp("1.1") }, 900),
    ]);
    await settle();
    expect(results).toEqual([false, true, true]);
    expect(dueByTs(h.later.laterItems())).toEqual([
      ["1.1", 900],
      ["3.3", undefined],
    ]);
    expect(h.flashes).toHaveLength(1);
  });

  test("a reminder change is optimistic and reverts on failure", async () => {
    const h = await loaded([item(stamp("1.1"), 100)]);
    const seen = observe(() => h.later.reminderDue({ channelId: C1, ts: stamp("1.1") }));
    flush();
    h.failFor(stamp("1.1"));
    const rejected = h.later.clearReminder(C1, stamp("1.1"));
    flush();
    expect(await rejected).toBe(false);
    await settle();
    expect(seen).toEqual([100, undefined, 100]);
  });

  test("a reminder on an unsaved message saves it with the due date", async () => {
    const { calls, later } = await loaded([]);
    await later.setReminder({ channelId: C1, ts: stamp("1.1") }, 700);
    expect(later.reminderDue({ channelId: C1, ts: stamp("1.1") })).toBe(700);
    expect(calls).toEqual([["saveWithReminder", C1, stamp("1.1"), 700]]);
  });

  test("a reminder on a saved message updates it and can be cleared", async () => {
    const { calls, later } = await loaded([item(stamp("1.1"))]);
    await later.setReminder({ channelId: C1, ts: stamp("1.1") }, 700);
    await later.clearReminder(C1, stamp("1.1"));
    expect(later.reminderDue({ channelId: C1, ts: stamp("1.1") })).toBeUndefined();
    expect(calls).toEqual([
      ["updateSaved", C1, stamp("1.1"), { dateDue: 700 }],
      ["updateSaved", C1, stamp("1.1"), { dateDue: 0 }],
    ]);
  });

  test("moving a text reminder updates its time and reverts on failure", async () => {
    const h = await loaded([{ dateDue: 100, id: "Sa1", text: "buy milk" }]);
    await h.later.setReminder({ id: "Sa1" }, 700);
    expect(h.later.reminderDue({ id: "Sa1" })).toBe(700);
    expect(h.calls).toEqual([["updateReminder", "Sa1", 700]]);
    h.fail(true);
    expect(await h.later.setReminder({ id: "Sa1" }, 900)).toBe(false);
    expect(h.later.reminderDue({ id: "Sa1" })).toBe(700);
  });

  test("completing a text reminder removes it and leaves saved messages", async () => {
    const reminder = { id: "Sa1", text: "buy milk" };
    const { calls, later } = await loaded([item(stamp("1.1")), reminder]);
    expect(await later.completeReminder("Sa1")).toBe(true);
    await settle();
    expect(later.laterItems()).toEqual([item(stamp("1.1"))]);
    expect(calls).toEqual([["completeReminder", "Sa1"]]);
  });

  test("a second change for the same message is rejected while one is pending", async () => {
    const { calls, later } = await loaded([item(stamp("1.1"))]);
    const first = later.toggleSaveForLater(C1, stamp("1.1"));
    const second = later.toggleSaveForLater(C1, stamp("1.1"));
    expect(await second).toBe(false);
    expect(await first).toBe(true);
    expect(calls).toHaveLength(1);
  });

  test("changes are ignored while the list is loading", async () => {
    const h = harness([item(stamp("1.1"))]);
    const loading = h.later.ensureLaterLoaded();
    flush();
    expect(h.later.laterLoading()).toBe(true);
    expect(await h.later.toggleSaveForLater(C1, stamp("2.2"))).toBe(false);
    await loading;
    expect(h.later.laterLoading()).toBe(false);
    expect(h.calls).toHaveLength(0);
  });

  test("reloads on realtime events only after the list was requested", async () => {
    const h = harness([item(stamp("1.1"))]);
    h.later.reloadIfRequested();
    await settle();
    expect(h.fetches()).toBe(0);
    await h.later.ensureLaterLoaded();
    h.setServer([item(stamp("1.1")), item(stamp("5.5"))]);
    h.later.reloadIfRequested();
    await settle();
    expect(messageTs(h.later.laterItems())).toEqual([stamp("1.1"), stamp("5.5")]);
    h.setServer([]);
    h.later.reloadIfRequested();
    await settle();
    expect(h.later.laterItems()).toHaveLength(0);
  });

  test("a failed load surfaces as an error and a retry recovers", async () => {
    const h = harness([item(stamp("1.1"))]);
    h.failLoad(true);
    await h.later.ensureLaterLoaded();
    expect(h.later.laterLoadFailed()).toBe(true);
    expect(h.later.laterLoading()).toBe(false);
    h.failLoad(false);
    await h.later.ensureLaterLoaded();
    await settle();
    expect(h.later.laterLoadFailed()).toBe(false);
    expect(h.later.laterItems()).toHaveLength(1);
  });
});
