import { describe, expect, test } from "bun:test";
import {
  type CustomGroup,
  type Facts,
  parseCustomGroups,
  type Sample,
  textMatches,
} from "../../../../packages/plugins/src/notification-groups/protocol/groups";
import {
  allows,
  loudest,
  quiet,
} from "../../../../packages/plugins/src/notification-groups/protocol/levels";
import { createLevelFor } from "../../../../packages/plugins/src/notification-groups/protocol/policy";

const facts = (overrides: Partial<Facts> = {}): Facts => ({
  isMuted: () => false,
  isNotifyAll: () => false,
  isVip: () => false,
  pingwords: () => [],
  sectionsOf: () => [],
  vipOverridesDnd: () => false,
  ...overrides,
});

const sample = (overrides: Partial<Sample> = {}): Sample => ({
  channelId: "C1",
  kind: "mention",
  text: "hello World",
  userId: "U1",
  ...overrides,
});

const calm = { dnd: false, overrides: {} };

const group = (overrides: Partial<CustomGroup>): CustomGroup => ({
  id: "g",
  level: "notify",
  members: [],
  name: "G",
  ...overrides,
});

describe("levels", () => {
  test("loudest picks the highest and an empty list is hide", () => {
    expect(loudest(["silence", "breakthrough", "notify"])).toBe("breakthrough");
    expect(loudest([])).toBe("hide");
  });

  test.each([
    ["breakthrough", "alert", true],
    ["notify", "alert", true],
    ["silence", "alert", false],
    ["silence", "show", true],
    ["hide", "show", false],
  ] as const)("%s on %s is %s", (level, surface, expected) => {
    expect(allows(level, surface)).toBe(expected);
  });

  test("quiet only lowers notify", () => {
    expect(quiet("notify", true)).toBe("silence");
    expect(quiet("notify", false)).toBe("notify");
    expect(quiet("breakthrough", true)).toBe("breakthrough");
    expect(quiet("hide", true)).toBe("hide");
  });
});

describe("textMatches", () => {
  test.each([
    ["ignores case by default", "world", {}, "hello World", true],
    ["respects match case", "world", { matchCase: true }, "hello World", false],
    ["whole word rejects a substring", "or", { wholeWord: true }, "hello World", false],
    ["whole word accepts a separate word", "World", { wholeWord: true }, "hello World!", true],
    ["whole word treats unicode letters as word chars", "caf", { wholeWord: true }, "café", false],
    ["escapes regex characters", "a.c", {}, "abc", false],
    ["empty word never matches", "", {}, "anything", false],
  ] as const)("%s", (_name, word, options, text, expected) => {
    expect(textMatches(word, options, text)).toBe(expected);
  });
});

describe("levelFor", () => {
  test("an unclassified message falls back to notify", () => {
    expect(createLevelFor([], facts())(sample({ kind: "message" }), calm)).toBe("notify");
  });

  test("DND lowers notify to silence", () => {
    const levelFor = createLevelFor([], facts());
    expect(levelFor(sample(), { ...calm, dnd: true })).toBe("silence");
  });

  test("a muted channel lowers notify to silence", () => {
    const levelFor = createLevelFor([], facts({ isMuted: () => true }));
    expect(levelFor(sample({ kind: "dm" }), calm)).toBe("silence");
  });

  test("a VIP breaks through DND and mute only when Slack allows it", () => {
    const vip = { isMuted: () => true, isVip: (id: string) => id === "U1" };
    const strong = createLevelFor([], facts({ ...vip, vipOverridesDnd: () => true }));
    const weak = createLevelFor([], facts(vip));
    expect(strong(sample(), { ...calm, dnd: true })).toBe("breakthrough");
    expect(weak(sample(), { ...calm, dnd: true })).toBe("silence");
  });

  test("a custom group sets the level for its members", () => {
    const boss = group({ level: "breakthrough", members: [{ id: "U1", type: "user" }] });
    const levelFor = createLevelFor([boss], facts());
    expect(levelFor(sample(), { ...calm, dnd: true })).toBe("breakthrough");
    expect(levelFor(sample({ userId: "U2" }), calm)).toBe("notify");
  });

  test("a person group refines the kind groups, so a friend's DM can be hidden", () => {
    const friends = group({ level: "hide", members: [{ id: "U1", type: "user" }] });
    const levelFor = createLevelFor([friends], facts());
    expect(levelFor(sample({ kind: "dm" }), calm)).toBe("hide");
    expect(levelFor(sample({ kind: "dm", userId: "U2" }), calm)).toBe("notify");
  });

  test("the loudest matching person group wins in any order", () => {
    const hidden = group({ id: "a", level: "hide", members: [{ id: "C1", type: "channel" }] });
    const loud = group({ id: "b", level: "breakthrough", members: [{ id: "U1", type: "user" }] });
    expect(createLevelFor([hidden, loud], facts())(sample(), calm)).toBe("breakthrough");
    expect(createLevelFor([loud, hidden], facts())(sample(), calm)).toBe("breakthrough");
  });

  test("a section member matches channels in that section", () => {
    const quietSection = group({ level: "silence", members: [{ id: "S1", type: "section" }] });
    const levelFor = createLevelFor(
      [quietSection],
      facts({ sectionsOf: (id) => (id === "C1" ? ["S1"] : []) }),
    );
    expect(levelFor(sample({ kind: "message" }), calm)).toBe("silence");
    expect(levelFor(sample({ channelId: "C2", kind: "message" }), calm)).toBe("notify");
  });

  test("a word member matches message text", () => {
    const words = group({ level: "hide", members: [{ type: "word", word: "world" }] });
    expect(createLevelFor([words], facts())(sample({ kind: "message" }), calm)).toBe("hide");
  });

  test("a profile override replaces a group's level, including the fallback", () => {
    const levelFor = createLevelFor([group({ members: [{ id: "U1", type: "user" }] })], facts());
    expect(levelFor(sample(), { dnd: false, overrides: { g: "hide" } })).toBe("hide");
    const dm = sample({ kind: "dm", userId: "U2" });
    expect(levelFor(dm, { dnd: false, overrides: { dms: "silence" } })).toBe("silence");
    expect(levelFor(sample({ userId: "U2", kind: "message" }), calm)).toBe("notify");
    expect(
      levelFor(sample({ userId: "U2", kind: "message" }), {
        dnd: false,
        overrides: { "everything-else": "silence" },
      }),
    ).toBe("silence");
  });

  test("a keyword the user's stricter options reject is hidden unless a VIP sent it", () => {
    const strict = { pingwords: () => [{ word: "world", wholeWord: true }] };
    const text = { kind: "keyword", text: "worldwide" };
    expect(createLevelFor([], facts(strict))(sample(text), calm)).toBe("hide");
    const vip = facts({ ...strict, isVip: () => true });
    expect(createLevelFor([], vip)(sample(text), calm)).toBe("notify");
  });

  test("a keyword the options accept notifies", () => {
    const strict = facts({ pingwords: () => [{ word: "world", wholeWord: true }] });
    expect(createLevelFor([], strict)(sample({ kind: "keyword" }), calm)).toBe("notify");
  });
});

describe("parseCustomGroups", () => {
  test("keeps valid groups and drops the rest", () => {
    const valid = group({ members: [{ id: "U1", type: "user" }] });
    const parsed = parseCustomGroups([valid, { id: "x" }, { ...valid, level: "loud" }]);
    expect(parsed).toEqual([valid]);
  });

  test("rejects a non-array", () => {
    expect(parseCustomGroups({})).toBeUndefined();
  });
});
