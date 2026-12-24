import { expect, test } from "bun:test";
import { parseUserId } from "@slock/slack";
import { createSenderLog } from "../../../../packages/plugins/src/notifications/protocol/senders";

test("remembers the sender of a message", () => {
  const log = createSenderLog();
  log.record("C1", "1.1", "U123ABC");
  expect(log.senderOf("C1", "1.1")).toBe(parseUserId("U123ABC"));
  expect(log.senderOf("C2", "1.1")).toBeUndefined();
});

test("ignores messages without a user", () => {
  const log = createSenderLog();
  log.record("C1", "1.1", undefined);
  log.record("C1", "1.2", "bot");
  expect(log.senderOf("C1", "1.1")).toBeUndefined();
  expect(log.senderOf("C1", "1.2")).toBeUndefined();
});

test("forgets the oldest message past the limit", () => {
  const log = createSenderLog();
  for (let i = 0; i < 201; i++) log.record("C1", `${i}.0`, "U123ABC");
  expect(log.senderOf("C1", "0.0")).toBeUndefined();
  expect(log.senderOf("C1", "200.0")).toBe(parseUserId("U123ABC"));
});
