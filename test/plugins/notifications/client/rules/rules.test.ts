import { describe, expect, test } from "bun:test";
import {
  decide,
  textMatches,
} from "../../../../../packages/plugins/src/notifications/client/rules/decide";
import {
  availableActions,
  type Condition,
  isComplete,
  isRule,
  type Rule,
  slackShape,
} from "../../../../../packages/plugins/src/notifications/client/rules/rule";
import { ch } from "../../../../support/slack";

const rule = (action: Rule["action"], ...when: Condition[]): Rule => ({
  action,
  id: "r",
  when,
});

const sample = { channelId: "C1", kind: "mention", text: "hello World", userId: "U1" };

describe("textMatches", () => {
  test.each([
    ["ignores case by default", "world", {}, "hello World", true],
    ["respects match case", "world", { matchCase: true }, "hello World", false],
    ["finds a substring by default", "or", {}, "hello World", true],
    ["whole word rejects a substring", "or", { wholeWord: true }, "hello World", false],
    ["whole word accepts a separate word", "World", { wholeWord: true }, "hello World!", true],
    ["whole word treats unicode letters as word chars", "caf", { wholeWord: true }, "café", false],
    ["escapes regex characters", "a.c", {}, "abc", false],
    ["empty word never matches", "", {}, "anything", false],
  ] as const)("%s", (_name, word, options, text, expected) => {
    expect(textMatches(word, options, text)).toBe(expected);
  });
});

describe("decide", () => {
  test("shows by default", () => {
    expect(decide([], sample)).toBe("show");
  });

  test("a matching hide rule hides", () => {
    expect(decide([rule("hide", { field: "channel", value: "C1" })], sample)).toBe("hide");
  });

  test("conditions are ANDed", () => {
    const rules = [
      rule("hide", { field: "channel", value: "C1" }, { field: "sender", value: "U2" }),
    ];
    expect(decide(rules, sample)).toBe("show");
  });

  test("not inverts a condition", () => {
    const rules = [rule("silence", { field: "channel", not: true, value: "C2" })];
    expect(decide(rules, sample)).toBe("silence");
  });

  test("hide beats silence in any order", () => {
    const silence = rule("silence", { field: "kind", value: "mention" });
    const hide = rule("hide", { field: "text", value: "world" });
    expect(decide([hide, silence], sample)).toBe("hide");
    expect(decide([silence, hide], sample)).toBe("hide");
  });

  test("a sender condition never matches an unknown sender", () => {
    const rules = [rule("hide", { field: "sender", value: "U1" })];
    expect(decide(rules, { ...sample, userId: undefined })).toBe("show");
  });

  test("notify and mute rules do not change the verdict", () => {
    const rules = [rule("notify", { field: "text", value: "hello" })];
    expect(decide(rules, sample)).toBe("show");
  });

  describe("strict pingwords", () => {
    const strict = [rule("notify", { field: "text", matchCase: true, value: "Slock" })];
    const keyword = { ...sample, kind: "keyword" };

    test("hides a keyword notification the strict word does not match", () => {
      expect(decide(strict, { ...keyword, text: "i like slock" })).toBe("hide");
    });

    test("keeps one the strict word matches", () => {
      expect(decide(strict, { ...keyword, text: "i like Slock" })).toBe("show");
    });

    test("leaves other kinds alone", () => {
      expect(decide(strict, { ...sample, text: "i like slock" })).toBe("show");
    });

    test("plain pingwords never hide", () => {
      const plain = [rule("notify", { field: "text", value: "Slock" })];
      expect(decide(plain, { ...keyword, text: "nothing here" })).toBe("show");
    });
  });
});

describe("slackShape", () => {
  test("a lone text notify is a pingword", () => {
    expect(slackShape(rule("notify", { field: "text", value: " hi ", wholeWord: true }))).toEqual({
      kind: "word",
      options: { matchCase: undefined, wholeWord: true },
      word: "hi",
    });
  });

  test("a lone channel notify and mute map to channel prefs", () => {
    const when: Condition = { field: "channel", value: "C0123ABCD" };
    expect(slackShape(rule("notify", when))).toEqual({ channelId: ch("C0123ABCD"), kind: "all" });
    expect(slackShape(rule("mute", when))).toEqual({ channelId: ch("C0123ABCD"), kind: "muted" });
  });

  test.each([
    ["negated", rule("notify", { field: "text", not: true, value: "x" })],
    ["compound", rule("notify", { field: "text", value: "x" }, { field: "kind", value: "dm" })],
    ["local action", rule("hide", { field: "text", value: "x" })],
    ["empty value", rule("notify", { field: "text", value: " " })],
  ])("%s rules stay local", (_name, local) => {
    expect(slackShape(local)).toBeUndefined();
  });
});

describe("availableActions and isComplete", () => {
  test("compound conditions only offer local actions", () => {
    expect(
      availableActions([
        { field: "text", value: "x" },
        { field: "kind", value: "dm" },
      ]),
    ).toEqual(["silence", "hide"]);
  });

  test("a lone channel offers all four", () => {
    expect(availableActions([{ field: "channel", value: "C0123ABCD" }])).toEqual([
      "notify",
      "silence",
      "hide",
      "mute",
    ]);
  });

  test("blank values and impossible actions are incomplete", () => {
    expect(isComplete(rule("hide", { field: "text", value: " " }))).toBe(false);
    expect(isComplete(rule("mute", { field: "text", value: "x" }))).toBe(false);
    expect(isComplete(rule("hide", { field: "text", value: "x" }))).toBe(true);
  });
});

describe("isRule", () => {
  test("accepts a stored rule and rejects junk", () => {
    expect(isRule(rule("hide", { field: "kind", value: "dm" }))).toBe(true);
    expect(isRule(rule("hide", { field: "kind", value: "bogus" }))).toBe(false);
    expect(isRule({ action: "explode", id: "r", when: [] })).toBe(false);
    expect(isRule(null)).toBe(false);
  });
});
