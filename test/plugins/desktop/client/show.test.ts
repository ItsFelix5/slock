import { expect, test } from "bun:test";
import { showHandler } from "../../../../packages/plugins/src/desktop/client/show";
import { RAISE_TITLE, showEvent } from "../../../../packages/plugins/src/desktop/protocol/wire";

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
