import { afterEach, beforeEach, expect, test } from "bun:test";
import { render } from "@solidjs/web";
import { flush } from "solid-js";
import { startFakeEnv } from "../../fakeEnv";

let fake: Awaited<ReturnType<typeof startFakeEnv>>;
let dispose: (() => void) | undefined;

beforeEach(async () => {
  fake = await startFakeEnv();
});
afterEach(() => {
  dispose?.();
  document.body.replaceChildren();
  fake.stop();
});

async function openMenu(type: string) {
  const { default: ContextMenu } = await import(
    "../../../../packages/ui/src/overlay/menu/ContextMenu"
  );
  const { default: MenuItem } = await import("../../../../packages/ui/src/overlay/menu/MenuItem");
  const host = document.createElement("div");
  document.body.append(host);
  dispose = render(
    () => (
      <ContextMenu onClose={() => {}} open x={0} y={0}>
        <input id="field" type={type} />
        <MenuItem id="first">first</MenuItem>
        <MenuItem id="last">last</MenuItem>
      </ContextMenu>
    ),
    host,
  );
  flush();
  await Promise.resolve();
  document.getElementById("field")?.focus();
}

async function press(key: string) {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key });
  document.activeElement?.dispatchEvent(event);
  await Promise.resolve();
  return { focused: document.activeElement?.id, prevented: event.defaultPrevented };
}

test("arrows move between a text field and the items", async () => {
  await openMenu("text");
  expect((await press("ArrowDown")).focused).toBe("first");
  expect((await press("ArrowUp")).focused).toBe("field");
  expect((await press("ArrowUp")).focused).toBe("last");
});

test.each(["f", "Home", "End", "Tab"])("a text field keeps %s", async (key) => {
  await openMenu("text");
  expect(await press(key)).toEqual({ focused: "field", prevented: false });
});

test("a date field keeps its arrows", async () => {
  await openMenu("datetime-local");
  expect(await press("ArrowDown")).toEqual({ focused: "field", prevented: false });
});
