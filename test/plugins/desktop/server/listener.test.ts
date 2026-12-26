import { expect, test } from "bun:test";
import {
  CHECK_AFTER,
  createListener,
  launchUrl,
} from "../../../../packages/plugins/src/desktop/server/listener";
import type { Notice } from "../../../../packages/plugins/src/desktop/server/platform/platform";
import type { Session } from "../../../../packages/plugins/src/desktop/server/session";
import { createFakeEnv } from "../../../support/core";
import { session } from "./fixtures";

function harness(current: Session, expired = false) {
  const env = createFakeEnv();
  const notices: Notice[] = [];
  let socket: { send(data: string): void } | undefined;
  const listener = createListener({
    env,
    gateway: {
      close: () => {
        socket = undefined;
      },
      open: (opened) => {
        socket = opened;
      },
    },
    notify: (notice) => notices.push(notice),
    signedOut: () => Promise.resolve(expired),
  });
  listener.start(current);
  return {
    listener,
    listening: () => !!socket,
    notices,
    receive: (event: object) => socket?.send(JSON.stringify(event)),
  };
}

const notification = {
  channel: "C0000000001",
  content: "hello there",
  launchUri: "slack://channel?id=C0000000001&thread_ts=1700000000.000100",
  msg: "1700000009.000100",
  title: "#general",
  type: "desktop_notification",
};

test("turns an event into a notice about the message", () => {
  const { notices, receive } = harness(session());
  receive(notification);
  expect(notices).toHaveLength(1);
  expect(notices[0]).toMatchObject({ body: "hello there", title: "#general" });
  expect(notices[0]?.url).toBe(
    "slack://channel?id=C0000000001&message=1700000009.000100&thread_ts=1700000000.000100",
  );
});

test("builds the address a new window opens a link with", () => {
  const origin = "http://slock.localhost:5175";
  const link = "slack://channel?id=C0000000001&message=1700000009.000100";
  expect(new URL(launchUrl(origin, link)).searchParams.get("url")).toBe(link);
  expect(launchUrl(origin, undefined)).toBe(origin);
  expect(launchUrl(origin, undefined, "/C0000000001")).toBe(`${origin}/C0000000001`);
});

test("follows the page's rules", () => {
  const muted = harness(session({ muted: ["C0000000001"] }));
  muted.receive(notification);
  expect(muted.notices).toEqual([]);

  const hidden = harness(session({ overrides: { threads: "hide" } }));
  hidden.receive(notification);
  expect(hidden.notices).toEqual([]);
});

test("hears about do not disturb starting while no window is open", () => {
  const { notices, receive } = harness(session());
  receive({ snoozed_until: Number.MAX_SAFE_INTEGER, type: "dnd_updated" });
  receive(notification);
  expect(notices).toEqual([]);
  receive({ snoozed_until: null, type: "dnd_updated" });
  receive(notification);
  expect(notices).toHaveLength(1);
});

test("leaves the text out when previews are off", () => {
  const quiet = session();
  quiet.snapshot.showText = false;
  const { notices, receive } = harness(quiet);
  receive(notification);
  expect(notices[0]?.body).toBe("");
});

test("does not connect when notifications are off, and lets go when stopped", () => {
  const off = session();
  off.snapshot.enabled = false;
  expect(harness(off).listening()).toBe(false);

  const on = harness(session());
  expect(on.listening()).toBe(true);
  on.listener.stop();
  expect(on.listening()).toBe(false);
});

test("says so once when Slack no longer takes the sign-in, and stays quiet when offline", async () => {
  for (const expired of [true, false]) {
    const { listening, notices, receive } = harness(session(), expired);
    for (let tries = 0; tries < CHECK_AFTER; tries++)
      receive({ connected: false, type: "_status" });
    await Bun.sleep(0);
    expect(notices.map(({ title }) => title)).toEqual(expired ? ["Signed out of Slack"] : []);
    expect(listening()).toBe(!expired);
  }
});
