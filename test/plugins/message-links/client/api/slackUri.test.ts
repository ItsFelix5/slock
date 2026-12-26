import { expect, test } from "bun:test";
import {
  parseSlackChannelLink,
  parseSlackPermalink,
} from "../../../../../packages/plugins/src/message-links/client/api/slackPermalink";
import { parseSlackUri } from "../../../../../packages/plugins/src/message-links/client/api/slackUri";

const href = (uri: string) => {
  const parsed = parseSlackUri(uri);
  return parsed?.kind === "link" ? parsed.href : (parsed?.kind ?? "");
};

test("turns a channel address into the web link the app opens", () => {
  const link = href("slack://channel?team=T1&id=C0000000001");
  expect<string | null>(parseSlackChannelLink(link)).toBe("C0000000001");
  expect(parseSlackUri("slack://channel?team=T1&id=C0000000001")?.teamId).toBe("T1");
});

test("keeps the message and thread an address points at", () => {
  const link = href(
    "slack://channel?id=C0000000001&message=1700000009.000100&thread_ts=1700000000.000100",
  );
  expect(parseSlackPermalink(link)).toMatchObject({
    messageTs: "1700000009.000100",
    threadTs: "1700000000.000100",
  });
});

test("reads the other documented forms", () => {
  expect(parseSlackUri("slack://user?team=T1&id=U0000000001")).toMatchObject({
    kind: "user",
    userId: "U0000000001",
  });
  expect(href("slack://file?team=T1&id=F0000000001")).toBe(
    "https://app.slack.com/files/T1/F0000000001",
  );
  expect(href("slack://open?team=T1")).toBe("open");
  expect(href("slack://open/")).toBe("open");
});

test("leaves apps to their plugin, and says when it cannot open something", () => {
  expect(parseSlackUri("slack://app?team=T1&id=A1")).toBeNull();
  expect(parseSlackUri("https://slack.com")).toBeNull();
  // Signing in handles these itself.
  expect(parseSlackUri("slack://T1/magic-login/abc")).toBeNull();
  expect(href("slack://channel?id=nope")).toBe("unsupported");
});
