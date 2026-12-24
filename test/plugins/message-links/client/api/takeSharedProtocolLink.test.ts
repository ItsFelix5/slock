import { afterEach, expect, test } from "bun:test";
import { flush } from "solid-js";
import {
  createIncomingShare,
  fromWebSlock,
  takeSharedProtocolLink,
} from "../../../../../packages/plugins/src/message-links/client/api/incomingLinks";

const realPerformance = globalThis.performance;

// The address bar is left out on purpose: the shell has already rewritten it by now.
function openedWith(query: string) {
  const marks = new Set<string>();
  const fake = {
    getEntriesByName: (name: string) => (marks.has(name) ? [{ name }] : []),
    getEntriesByType: () => [{ name: `http://slock.localhost:5175/?${query}` }],
    mark: (name: string) => marks.add(name),
  };
  Object.assign(globalThis, { performance: fake });
}

afterEach(() => {
  Object.assign(globalThis, { performance: realPerformance });
});

const link = "web+slock://team.slack.com/archives/C0000000001/p1700009000000100";

test("finds the linked message the page was opened with, once", () => {
  openedWith(`url=${encodeURIComponent(link)}`);
  expect(takeSharedProtocolLink()).toBe(
    "https://team.slack.com/archives/C0000000001/p1700009000000100",
  );
  expect(takeSharedProtocolLink()).toBeUndefined();
});

test("finds shared text the same way", () => {
  openedWith("share-title=Look&share-url=https%3A%2F%2Fexample.com");
  const share = createIncomingShare();
  share.consumeShareTarget();
  flush();
  expect(share.pendingShareText()).toBe("Look\nhttps://example.com");
});

test("takes a slack:// address as it is", () => {
  openedWith(`url=${encodeURIComponent("slack://user?team=T1&id=U1")}`);
  expect(takeSharedProtocolLink()).toBe("slack://user?team=T1&id=U1");
});

test("ignores a web+slock: address that leaves Slack", () => {
  const elsewhere = "web+slock://example.com/archives/C0000000001/p1700009000000100";
  openedWith(`url=${encodeURIComponent(elsewhere)}`);
  expect(takeSharedProtocolLink()).toBeUndefined();
});

test("ignores other addresses", () => {
  openedWith("url=https%3A%2F%2Fexample.com");
  expect(takeSharedProtocolLink()).toBeUndefined();
});

test("turns a web+slock: link into the web one, also outside a launch", () => {
  expect(fromWebSlock(link)).toBe("https://team.slack.com/archives/C0000000001/p1700009000000100");
  expect(fromWebSlock("https://team.slack.com/archives/C0000000001")).toBeUndefined();
});
