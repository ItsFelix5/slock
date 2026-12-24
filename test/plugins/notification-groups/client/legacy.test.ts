import { expect, test } from "bun:test";
import { groupsFromRules } from "../../../../packages/plugins/src/notification-groups/client/legacy";

const rule = (action: string, when: unknown[]) => ({ id: "r1", action, when });

test("single sender and channel rules become one-member groups", () => {
  expect(groupsFromRules([rule("hide", [{ field: "sender", value: "U123ABC" }])])).toEqual([
    { id: "r1", level: "hide", members: [{ id: "U123ABC", type: "user" }], name: "Person rule" },
  ]);
  expect(groupsFromRules([rule("silence", [{ field: "channel", value: "C123ABC" }])])).toEqual([
    {
      id: "r1",
      level: "silence",
      members: [{ id: "C123ABC", type: "channel" }],
      name: "Channel rule",
    },
  ]);
});

test("multi-condition, negated, mute and text rules are dropped", () => {
  const sender = { field: "sender", value: "U123ABC" };
  expect(
    groupsFromRules([
      rule("hide", [sender, sender]),
      rule("hide", [{ ...sender, not: true }]),
      rule("mute", [{ field: "channel", value: "C123ABC" }]),
      rule("hide", [{ field: "text", value: "hi" }]),
    ]),
  ).toEqual([]);
});
