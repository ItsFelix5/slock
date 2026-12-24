import { afterEach, expect, test } from "bun:test";
import { showKeyHints } from "../../../packages/ui/src/overlay/keyHints";

const clicked: string[] = [];

afterEach(() => {
  press("Escape");
  clicked.length = 0;
  document.body.replaceChildren();
});

function target(name: string) {
  const button = document.createElement("button");
  button.addEventListener("click", () => clicked.push(name));
  document.body.append(button);
  return button;
}

function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key, ...init });
  document.body.dispatchEvent(event);
  return event;
}

const hints = () => [...document.querySelectorAll(".key-hint")].map((hint) => hint.textContent);

test("a digit clicks its target and removes the hints", () => {
  showKeyHints([target("first"), target("second")]);
  expect(hints()).toEqual(["1", "2"]);

  expect(press("2").defaultPrevented).toBe(true);
  expect(clicked).toEqual(["second"]);
  expect(hints()).toEqual([]);
});

test("Escape dismisses without clicking", () => {
  showKeyHints([target("first"), target("second")]);

  expect(press("Escape").defaultPrevented).toBe(true);
  expect(hints()).toEqual([]);
  expect(clicked).toEqual([]);
});

test("other keys and browser shortcuts dismiss and pass through", () => {
  showKeyHints([target("first"), target("second")]);
  expect(press("j").defaultPrevented).toBe(false);
  expect(hints()).toEqual([]);

  showKeyHints([target("first"), target("second")]);
  expect(press("1", { ctrlKey: true }).defaultPrevented).toBe(false);
  expect(clicked).toEqual([]);
});
