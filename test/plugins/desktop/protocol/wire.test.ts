import { expect, test } from "bun:test";
import { parseSnapshot } from "../../../../packages/plugins/src/desktop/protocol/wire";

test("keeps what a notification decision needs and drops the rest", () => {
  const snapshot = parseSnapshot({
    enabled: true,
    extra: 1,
    rules: {
      custom: [{ id: "a", level: "hide", members: [], name: "A" }, { nonsense: true }],
      muted: ["C1", 2],
      overrides: { dms: "silence", threads: "loud" },
      pingwords: [{ word: "slock", wholeWord: true }, "bare"],
      sections: { C1: ["s1", null] },
    },
  });
  expect(snapshot).toEqual({
    enabled: true,
    rules: {
      custom: [{ id: "a", level: "hide", members: [], name: "A" }],
      dndUntil: undefined,
      muted: ["C1"],
      notifyAll: [],
      overrides: { dms: "silence" },
      overridesUntil: undefined,
      pingwords: [{ matchCase: false, wholeWord: true, word: "slock" }],
      sections: { C1: ["s1"] },
      vipOverridesDnd: false,
      vips: [],
    },
    showText: false,
  });
});

test("refuses anything without rules", () => {
  expect(parseSnapshot({ enabled: true })).toBeUndefined();
  expect(parseSnapshot("x")).toBeUndefined();
});
