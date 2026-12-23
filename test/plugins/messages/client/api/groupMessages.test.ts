import { describe, expect, test } from "bun:test";
import { includesTs } from "@slock/plugins/messages/client/api/groupedMessages";
import { createMessageGrouper } from "@slock/plugins/messages/client/api/groupMessages";
import type { Message } from "@slock/types";
import { message, slackTs } from "../messageFixture";

const gone = (seconds: number, extra: Partial<Message> = {}) =>
  message(slackTs(seconds), { deleted: true, ...extra });
const group = () => createMessageGrouper((m) => !!m.deleted && !m.replyCount);
const shape = (messages: Message[]) => messages.map((m) => m.grouped?.length ?? 1);

describe("message grouper", () => {
  test("merges neighboring deleted messages and keeps every original", () => {
    const originals = [gone(1), gone(2), gone(3)];
    const [run] = group()(originals);
    expect(run?.grouped).toEqual(originals);
    expect(run && includesTs(run, slackTs(3))).toBe(true);
  });

  test("keeps a deleted root with replies on its own line", () => {
    const messages = [gone(1), gone(2, { replyCount: 1 }), gone(3)];
    expect(shape(group()(messages))).toEqual([1, 1, 1]);
  });

  test("splits on a new day and at the unread divider", () => {
    const days = [gone(1, { day: "Monday" }), gone(2, { day: "Tuesday" })];
    expect(shape(group()(days))).toEqual([1, 1]);
    const unread = [gone(1), gone(2), gone(3), gone(4)];
    expect(shape(group()(unread, 2000))).toEqual([2, 2]);
  });
});
