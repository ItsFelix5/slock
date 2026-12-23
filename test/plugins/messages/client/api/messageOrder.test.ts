import { expect, test } from "bun:test";
import { dedupeMessages } from "../../../../../packages/plugins/src/messages/client/api/messageMerge";
import { findUnreadDividerIndex } from "../../../../../packages/plugins/src/messages/client/lib/unreadDivider";
import { message, slackTs } from "../messageFixture";

const before = message(slackTs(1_797_369_200, 55_409));
const trigger = message(slackTs(1_797_369_200, 216_629));
const reply = message(slackTs(1_797_369_200, 300), { isEphemeral: true });
const secondReply = message(slackTs(1_797_369_200, 400), { isEphemeral: true });
const next = message(slackTs(1_797_369_201, 105_649));

test("ephemerals follow the message sent in the same second and stay above later ones", () => {
  expect(dedupeMessages([next, secondReply, reply, trigger, before])).toEqual([
    before,
    trigger,
    reply,
    secondReply,
    next,
  ]);
});

test("an ephemeral never produces a second unread divider", () => {
  const anchor = Number(before.ts) * 1000;
  const list = [before, trigger, reply, next];
  expect(findUnreadDividerIndex(list, anchor)).toBe(1);
  expect(findUnreadDividerIndex(list.slice(2), anchor)).toBe(0);
  expect(findUnreadDividerIndex([reply, next], Number(next.ts) * 1000)).toBe(-1);
});
