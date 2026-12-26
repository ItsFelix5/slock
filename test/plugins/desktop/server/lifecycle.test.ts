import { expect, test } from "bun:test";
import {
  CLOSE_MS,
  createLifecycle,
  EXIT_AFTER_MS,
  LISTEN_AFTER_MS,
  OPENING_MS,
  RAISE_MS,
} from "../../../../packages/plugins/src/desktop/server/lifecycle";
import { createFakeEnv } from "../../../support/core";

function harness(staysAlive = true) {
  const env = createFakeEnv();
  const log: string[] = [];
  const lifecycle = createLifecycle({
    env,
    close: () => log.push("close"),
    exit: () => log.push("exit"),
    launch: (url, view) => log.push(`launch ${url ?? view ?? ""}`.trim()),
    listen: () => log.push("listen"),
    raise: () => log.push("raise"),
    remember: (open) => log.push(open ? "remember" : "forget"),
    staysAlive: () => staysAlive,
    stopListening: () => log.push("stop"),
  });
  const window = () => {
    const sent: unknown[] = [];
    return { send: (data: string) => sent.push(JSON.parse(data)), sent };
  };
  const launches = () => log.filter((line) => line.startsWith("launch"));
  return { env, launches, lifecycle, log, window };
}

const link = "slack://channel?id=C1&message=2.000001";

test("asks the open window instead of opening another, and raises it", () => {
  const { env, launches, lifecycle, log, window } = harness();
  const open = window();
  lifecycle.opened(open);
  lifecycle.open();
  lifecycle.open(link);
  expect(launches()).toEqual([]);
  expect(open.sent).toEqual([{ type: "desktop_show" }, { type: "desktop_show", url: link }]);
  env.advance(RAISE_MS);
  expect(log.filter((line) => line === "raise")).toHaveLength(2);
});

test("opens one window however often it is asked while that one loads", () => {
  const { launches, lifecycle, window } = harness();
  lifecycle.open();
  lifecycle.open();
  lifecycle.open(link);
  expect(launches()).toEqual(["launch"]);

  const open = window();
  lifecycle.opened(open);
  expect(open.sent).toEqual([]);
  lifecycle.ready();
  lifecycle.ready();
  expect(open.sent).toEqual([{ type: "desktop_show", url: link }]);
});

test("tries again when a window never turned up, and once it has closed", () => {
  const { env, launches, lifecycle, window } = harness();
  lifecycle.open();
  env.advance(OPENING_MS);
  lifecycle.open();
  expect(launches()).toHaveLength(2);

  const open = window();
  lifecycle.opened(open);
  lifecycle.closed(open);
  lifecycle.open(link);
  expect(launches().at(-1)).toBe(`launch ${link}`);
});

test("listens shortly after the last window closes, and a reload does not count", () => {
  const { env, lifecycle, log, window } = harness();
  const [a, b, c] = [window(), window(), window()];
  lifecycle.opened(a);
  lifecycle.opened(b);
  lifecycle.closed(a);
  env.advance(EXIT_AFTER_MS);
  expect(log).not.toContain("listen");
  expect(log).not.toContain("forget");

  lifecycle.closed(b);
  env.advance(LISTEN_AFTER_MS - 1);
  lifecycle.opened(c);
  env.advance(EXIT_AFTER_MS);
  expect(log).not.toContain("listen");

  lifecycle.closed(c);
  env.advance(EXIT_AFTER_MS);
  expect(log.slice(-2)).toEqual(["forget", "listen"]);
});

test("exits when nothing would show that it is still running", () => {
  const { env, lifecycle, log } = harness(false);
  lifecycle.idle();
  env.advance(EXIT_AFTER_MS);
  expect(log).toEqual(["listen", "exit"]);
});

test("opens where the last window was, unless there is a link", () => {
  const { env, launches, lifecycle } = harness();
  lifecycle.viewed("/C1");
  lifecycle.open();
  env.advance(OPENING_MS);
  lifecycle.open(link);
  expect(launches()).toEqual(["launch /C1", `launch ${link}`]);
});

test("closes the window before quitting, and not one that closed itself", () => {
  for (const closesItself of [false, true]) {
    const { env, lifecycle, log, window } = harness();
    const open = window();
    lifecycle.opened(open);
    log.length = 0;
    lifecycle.quit();
    expect(open.sent).toEqual([{ type: "desktop_quit" }]);
    if (closesItself) lifecycle.closed(open);
    env.advance(RAISE_MS);
    env.advance(CLOSE_MS);
    env.advance(EXIT_AFTER_MS);
    expect(log).toEqual(closesItself ? ["forget", "exit"] : ["close", "exit"]);
  }
});

test("quits at once with no window", () => {
  const { lifecycle, log } = harness();
  lifecycle.quit();
  expect(log).toEqual(["exit"]);
});
