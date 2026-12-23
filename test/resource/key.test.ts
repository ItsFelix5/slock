import { describe, expect, test } from "bun:test";
import { createResourceCache } from "../../packages/resource/src/cache";
import { stableKey } from "../../packages/resource/src/key";
import { createFakeClock, manualLoader } from "../support/resource";

describe("stableKey", () => {
  test("object property order does not change the key", () => {
    expect(stableKey({ a: 1, b: { c: 2, d: 3 } })).toBe(stableKey({ b: { d: 3, c: 2 }, a: 1 }));
  });

  test("array order and values do change the key", () => {
    expect(stableKey(["a", 1])).not.toBe(stableKey([1, "a"]));
    expect(stableKey(["a", 1])).not.toBe(stableKey(["a", "1"]));
  });

  test("equal object keys share one entry and one request", () => {
    const loader = manualLoader<{ id: string; page: number }, string>();
    const cache = createResourceCache({ env: createFakeClock(), load: loader.load });
    cache.subscribe({ id: "a", page: 1 }, () => {});
    cache.subscribe({ page: 1, id: "a" }, () => {});
    expect(loader.calls).toHaveLength(1);
  });
});

describe("stableKey encoding", () => {
  const reference = (key: unknown) =>
    JSON.stringify(key, (_name, value: unknown) =>
      typeof value === "object" && value !== null && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
        : value,
    ) ?? "undefined";

  test("matches the sorted JSON form for every key shape", () => {
    const keys = [
      "U1",
      5,
      null,
      undefined,
      { b: 1, a: undefined, c: null },
      {},
      { channelId: "C1", ts: "1.2" },
      { a: { z: 1, y: 2 } },
      [1, { b: 1, a: 2 }],
      new Date(0),
    ];
    for (const key of keys) expect(stableKey(key)).toBe(reference(key));
  });
});
