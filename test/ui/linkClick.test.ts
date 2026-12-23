import { afterEach, expect, test } from "bun:test";
import { onLinkClick, opensBeside } from "../../packages/ui/src/linkClick";

let cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups) cleanup();
  cleanups = [];
  document.body.replaceChildren();
});

function link(href: string, parent: HTMLElement = document.body) {
  const anchor = document.createElement("a");
  anchor.href = href;
  parent.append(anchor);
  return anchor;
}

function click(target: HTMLElement, init: MouseEventInit = {}) {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

function auxClick(target: HTMLElement, init: MouseEventInit) {
  const event = new MouseEvent("auxclick", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

test("sees link clicks even when a body-level handler stops propagation", () => {
  const seen: string[] = [];
  const stopAtBody = (event: Event) => event.stopPropagation();
  document.body.addEventListener("click", stopAtBody);
  cleanups.push(() => document.body.removeEventListener("click", stopAtBody));
  cleanups.push(
    onLinkClick((anchor) => {
      seen.push(anchor.href);
      return true;
    }),
  );

  const anchor = link("https://acme.slack.com/archives/C123/p1700000000123456");
  const event = click(anchor);

  expect(seen).toEqual([anchor.href]);
  expect(event.defaultPrevented).toBe(true);
});

test("takes ctrl, meta and middle clicks so they never open a Slack tab", () => {
  const seen: boolean[] = [];
  cleanups.push(
    onLinkClick((_, event) => {
      seen.push(opensBeside(event));
      return true;
    }),
  );

  const anchor = link("https://acme.slack.com/docs/T1/F1");
  const events = [
    click(anchor),
    click(anchor, { ctrlKey: true }),
    click(anchor, { metaKey: true }),
    click(anchor, { shiftKey: true }),
    auxClick(anchor, { button: 1 }),
  ];

  expect(seen).toEqual([false, true, true, true, true]);
  expect(events.map((event) => event.defaultPrevented)).toEqual([true, true, true, true, true]);
});

test("ignores non-links, alt clicks, other buttons and editable links", () => {
  const seen: string[] = [];
  cleanups.push(
    onLinkClick((anchor) => {
      seen.push(anchor.href);
      return true;
    }),
  );

  const anchor = link("https://acme.slack.com/docs/T1/F1");
  click(document.body);
  click(anchor, { altKey: true });
  click(anchor, { button: 1 });
  auxClick(anchor, { button: 2 });
  auxClick(document.body, { button: 1 });

  const editor = document.createElement("div");
  editor.contentEditable = "true";
  document.body.append(editor);
  click(link("https://acme.slack.com/docs/T1/F2", editor));

  expect(seen).toEqual([]);
});

test("leaves the click alone when the handler declines it", () => {
  cleanups.push(onLinkClick(() => false));

  const event = click(link("https://example.com/"));

  expect(event.defaultPrevented).toBe(false);
});

test("stops listening after cleanup", () => {
  const seen: string[] = [];
  const stop = onLinkClick((anchor) => {
    seen.push(anchor.href);
    return true;
  });
  stop();

  click(link("https://acme.slack.com/docs/T1/F1"));

  expect(seen).toEqual([]);
});
