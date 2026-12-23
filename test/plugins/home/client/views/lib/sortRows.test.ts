import { describe, expect, test } from "bun:test";
import {
  effectiveSort,
  sortRows,
} from "../../../../../../packages/plugins/src/home/client/views/lib/sortRows";

describe("sortRows", () => {
  const rows = [
    { at: 1, name: "b" },
    { at: undefined, name: "c" },
    { at: 3, name: "a" },
  ];
  const key = {
    activity: (r: (typeof rows)[number]) => r.at,
    name: (r: (typeof rows)[number]) => r.name,
  };

  test("recent puts the latest first and unknown last, without mutating", () => {
    expect(sortRows(rows, "recent", key).map((r) => r.name)).toEqual(["a", "b", "c"]);
    expect(rows[0]?.name).toBe("b");
  });

  test("default sorts by name", () => {
    expect(sortRows(rows, "default", key).map((r) => r.name)).toEqual(["a", "b", "c"]);
  });

  test("only DM sections default to recent", () => {
    expect(effectiveSort("direct_messages", undefined)).toBe("recent");
    expect(effectiveSort("recent_apps", undefined)).toBe("recent");
    expect(effectiveSort("standard", undefined)).toBe("default");
    expect(effectiveSort("standard", "recent")).toBe("recent");
    expect(effectiveSort("direct_messages", "default")).toBe("default");
  });
});
