import { afterEach, describe, expect, test } from "bun:test";
import { formatTimeFromMs, setClockSource } from "@slock/core";
import type { UserPrefs } from "@slock/types";
import { flush } from "solid-js";
import { createFakeEnv } from "../../../support/core";
import { userPrefs } from "../../../support/prefs";
import { ch } from "../../../support/slack";
import { settle, startPrefs } from "./prefsHarness";

const A = ch("C1");
const B = ch("C2");

const ok = () => new Response(JSON.stringify({ ok: true }));
const failure = () => new Response(JSON.stringify({ error: "boom", ok: false }), { status: 500 });

const prefs = userPrefs;

function start(initial?: UserPrefs) {
  const env = createFakeEnv(1, 1_000_000);
  env.fetch.respond(
    "/api/dnd/snooze",
    () => new Response(JSON.stringify({ endtime: null, ok: true })),
  );
  return startPrefs(env, initial);
}

const bodyOf = (init: RequestInit | undefined) => JSON.parse(String(init?.body));

const notifyWrites = (env: Awaited<ReturnType<typeof start>>["env"]) =>
  env.fetch.calls
    .filter((call) => /notifications/.test(call.url))
    .map((call) => ({ url: call.url, ...bodyOf(call.init) }));

describe("mute toggles", () => {
  test("shows at once, writes the muted setting and offers an undo", async () => {
    const { env, store, undos } = await start(prefs());
    env.fetch.hold(/notifications/);
    const toggled = store.toggleMuteChannel(A);
    flush();
    expect(store.isChannelMuted(A)).toBe(true);
    expect(store.isNotifyPending(A, "muted")).toBe(true);
    env.fetch.pending()[0]?.resolve(ok());
    expect(await toggled).toBe(true);
    expect(notifyWrites(env)).toEqual([
      { name: "muted", url: `/api/channels/${A}/notifications`, value: "true" },
    ]);
    expect(undos).toEqual(["mute channel"]);
  });

  test("two channels write independently", async () => {
    const { env, store } = await start(prefs());
    env.fetch.hold(/notifications/);
    const first = store.toggleMuteChannel(A);
    const second = store.toggleMuteChannel(B);
    await settle();
    expect(env.fetch.pending()).toHaveLength(2);
    for (const call of env.fetch.pending()) call.resolve(ok());
    await Promise.all([first, second]);
    expect(store.isChannelMuted(A) && store.isChannelMuted(B)).toBe(true);
  });

  test("a failed write restores the last confirmed state and reports it", async () => {
    const { env, errors, store } = await start(
      prefs({ channelNotifications: { [B]: { muted: true } } }),
    );
    env.fetch.respond(/notifications/, failure);
    const synced = await store.toggleMuteChannel(A);
    await settle();
    expect(synced).toBe(false);
    expect(errors).toEqual(["Failed to update notification settings."]);
    expect(store.isChannelMuted(A)).toBe(false);
    expect(store.isChannelMuted(B)).toBe(true);
  });

  test("unmuting a channel muted elsewhere writes muted false", async () => {
    const { env, store } = await start(prefs({ channelNotifications: { [A]: { muted: true } } }));
    env.fetch.respond(/notifications/, ok);
    await store.toggleMuteChannel(A);
    expect(notifyWrites(env)[0]).toMatchObject({ name: "muted", value: "false" });
    expect(store.isChannelMuted(A)).toBe(false);
  });

  test("nothing is written before preferences have loaded", async () => {
    const { env, errors, store } = await start();
    expect(await store.toggleMuteChannel(A)).toBe(false);
    expect(errors).toHaveLength(1);
    expect(store.isChannelMuted(A)).toBe(false);
    expect(notifyWrites(env)).toEqual([]);
  });

  test("newer preferences replace the ones shown first", async () => {
    const { load, store } = await start(
      prefs({ channelNotifications: { [A]: { muted: true } }, highlightWords: ["old"] }),
    );
    await load(
      prefs({ channelNotifications: { [B]: { desktop: "everything" } }, highlightWords: ["new"] }),
    );
    expect(store.isChannelMuted(A)).toBe(false);
    expect(store.isChannelNotifyAll(B)).toBe(true);
    expect(store.highlightWords()).toEqual(["new"]);
  });

  test("a load during a write keeps the pending toggle on top", async () => {
    const { env, load, store } = await start(prefs());
    env.fetch.hold(/notifications/);
    const writing = store.toggleMuteChannel(A);
    await load(prefs());
    expect(store.isChannelMuted(A)).toBe(true);
    env.fetch.pending()[0]?.resolve(ok());
    await writing;
    await settle();
    expect(store.isChannelMuted(A)).toBe(true);
  });
});

describe("channel notification settings", () => {
  test("a level shows at once, refuses a second click, and reverts on failure", async () => {
    const { env, errors, store } = await start(prefs());
    env.fetch.hold(/notifications/);
    const first = store.setChannelNotify(A, "desktop", "everything");
    flush();
    expect(store.channelNotify(A).desktop).toBe("everything");
    expect(store.isNotifyPending(A, "desktop")).toBe(true);
    expect(await store.setChannelNotify(A, "desktop", "nothing")).toBe(false);
    for (const call of env.fetch.pending()) call.resolve(failure());
    expect(await first).toBe(false);
    await settle();
    expect(store.channelNotify(A).desktop).toBeUndefined();
    expect(errors).toEqual(["Failed to update notification settings."]);
  });

  test("desktop, mobile and @channel writes are separate and keep each other", async () => {
    const { env, store } = await start(prefs());
    env.fetch.respond(/notifications/, ok);
    await store.setChannelNotify(A, "desktop", "everything");
    await store.setChannelNotify(A, "mobile", "nothing");
    await store.setChannelNotify(A, "suppressAtChannel", true);
    expect(store.channelNotify(A)).toEqual({
      desktop: "everything",
      mobile: "nothing",
      suppressAtChannel: true,
    });
    expect(notifyWrites(env).map(({ name, value }) => [name, value])).toEqual([
      ["desktop", "everything"],
      ["mobile", "nothing"],
      ["suppress_at_channel", "true"],
    ]);
  });

  test("an external change replaces the shown level", async () => {
    const { load, store } = await start(
      prefs({ channelNotifications: { [A]: { desktop: "nothing" } } }),
    );
    await load(prefs({ channelNotifications: { [A]: { desktop: "everything" } } }));
    expect(store.isChannelNotifyAll(A)).toBe(true);
  });
});

describe("highlight words", () => {
  const words = (store: Awaited<ReturnType<typeof start>>["store"]) => store.highlightWords();

  test("duplicates differing only by case and blanks are not written", async () => {
    const { env, store } = await start(prefs({ highlightWords: ["Foo"] }));
    expect(await store.addHighlightWord("foo")).toBe(false);
    expect(await store.addHighlightWord("   ")).toBe(false);
    expect(env.fetch.calls.some((call) => /highlight-words/.test(call.url))).toBe(false);
    expect(words(store)).toEqual(["Foo"]);
  });

  test("a second change while one is in flight is refused and the first one wins", async () => {
    const { env, store } = await start(prefs());
    env.fetch.hold(/highlight-words/);
    const first = store.addHighlightWord("a");
    flush();
    const second = await store.addHighlightWord("b");
    await settle();
    expect(second).toBe(false);
    expect(store.isHighlightWordsPending()).toBe(true);
    env.fetch.pending()[0]?.resolve(ok());
    expect(await first).toBe(true);
    expect(words(store)).toEqual(["a"]);
    expect(store.isHighlightWordsPending()).toBe(false);
  });

  test("a failed write puts the previous words back", async () => {
    const { env, errors, store } = await start(prefs({ highlightWords: ["keep"] }));
    env.fetch.respond(/highlight-words/, failure);
    expect(await store.addHighlightWord("new")).toBe(false);
    expect(words(store)).toEqual(["keep"]);
    expect(errors).toEqual(["Failed to update pingwords."]);
    env.fetch.respond(/highlight-words/, ok);
    expect(await store.removeHighlightWord("keep")).toBe(true);
    expect(words(store)).toEqual([]);
  });

  test("matching is case insensitive and returns the matched text", async () => {
    const { store } = await start(prefs({ highlightWords: ["deploy"] }));
    expect(store.matchingHighlightWord("we Deploy now")).toBe("Deploy");
    expect(store.matchingHighlightWord("nothing here")).toBeUndefined();
  });
});

describe("dnd writes", () => {
  test("a failed snooze restores the previous state and a second call while pending is refused", async () => {
    const { env, errors, store } = await start(prefs());
    env.fetch.hold(/dnd\/snooze/);
    const first = store.snoozeDnd(30);
    flush();
    expect(store.dndSnoozedUntil()).toBe(1_000_000 + 30 * 60_000);
    expect(await store.snoozeDnd(60)).toBe(false);
    await settle();
    env.fetch.pending()[0]?.resolve(failure());
    expect(await first).toBe(false);
    expect(store.dndSnoozedUntil()).toBeNull();
    expect(errors).toEqual(["Failed to enable Do Not Disturb."]);
  });

  test("a failed end restores the running snooze", async () => {
    const { env, errors, store } = await start(prefs());
    env.fetch.respond(/dnd\/snooze/, ok);
    await store.snoozeDnd(30);
    env.fetch.respond(/dnd\/snooze/, failure);
    expect(await store.endDnd()).toBe(false);
    expect(store.isDndActive()).toBe(true);
    expect(errors).toEqual(["Failed to disable Do Not Disturb."]);
  });
});

describe("clock", () => {
  afterEach(() => setClockSource(() => true));
  const afternoon = new Date(2024, 4, 3, 13, 5).getTime();

  test("follows the 24 hour preference as it loads and changes", async () => {
    const { load } = await start(prefs());
    expect(formatTimeFromMs(afternoon)).toBe("13:05");
    await load(prefs({ clock24: false }));
    expect(formatTimeFromMs(afternoon)).toBe("1:05 PM");
    await load(prefs({ clock24: true }));
    expect(formatTimeFromMs(afternoon)).toBe("13:05");
  });
});
