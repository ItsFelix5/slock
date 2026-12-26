import { expect, test } from "bun:test";
import { showEvent } from "../../../packages/plugins/src/desktop/protocol/wire";
import { quitHandler, showHandler } from "../../../packages/plugins/src/desktop-window/client/show";
import { RAISE_TITLE } from "../../../packages/plugins/src/desktop-window/contract";

function harness(focused: boolean) {
  const log: string[] = [];
  const waiting: (() => void)[] = [];
  const run = showHandler({
    focus: () => log.push(`focus as ${document.title}`),
    hasFocus: () => focused,
    later: (next) => waiting.push(next),
    offerSwitch: () => log.push("offer"),
    open: (url) => log.push(url),
  });
  const settle = () => {
    for (const next of waiting.splice(0)) next();
  };
  return { log, run, settle };
}

test("opens the link, and titles itself for a moment so it can be found", () => {
  const { log, run, settle } = harness(true);
  document.title = "general";
  run(showEvent("slack://open"));
  expect(log).toEqual(["slack://open", `focus as ${RAISE_TITLE}`]);
  settle();
  expect(document.title).toBe("general");
});

test("offers a click when nothing raised it", () => {
  const { log, run, settle } = harness(false);
  run(showEvent(undefined));
  settle();
  expect(log.at(-1)).toBe("offer");
});

test("keeps that title while opening the link changes it, then lets the change through", async () => {
  const titles: string[] = [];
  const waiting: (() => void)[] = [];
  const run = showHandler({
    focus: () => {},
    hasFocus: () => true,
    later: (next) => waiting.push(next),
    offerSwitch: () => {},
    // The channel's title arrives a moment after the link is followed.
    open: () => queueMicrotask(() => (document.title = "random")),
  });
  document.title = "general";
  run(showEvent("slack://open"));
  run(showEvent("slack://open"));
  await Bun.sleep(5);
  titles.push(document.title);
  for (const next of waiting.splice(0)) next();
  await Bun.sleep(5);
  titles.push(document.title);
  expect(titles).toEqual([RAISE_TITLE, "random"]);
});

test("closes itself on quit, under a title the app can find it by", () => {
  const log: string[] = [];
  const waiting: (() => void)[] = [];
  const run = quitHandler({
    close: () => log.push(`close as ${document.title}`),
    gone: () => log.push("gone"),
    later: (next) => waiting.push(next),
  });
  document.title = "general";
  run(showEvent(undefined));
  run({ type: "desktop_quit" });
  for (const next of waiting.splice(0)) next();
  expect(log).toEqual(["gone", `close as ${RAISE_TITLE}`]);
  expect(document.title).toBe("general");
});
