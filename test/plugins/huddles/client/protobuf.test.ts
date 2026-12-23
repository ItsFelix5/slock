import { describe, expect, test } from "bun:test";
import {
  bytes,
  concat,
  flag,
  nested,
  read,
  text,
  uint,
} from "../../../../packages/plugins/src/huddles/client/chime/protobuf";
import { forAll, int } from "../../../support/core";

describe("protobuf", () => {
  test("matches the wire format byte for byte", () => {
    expect([...uint(1, 150)]).toEqual([8, 150, 1]);
    expect([...text(2, "testing")]).toEqual([18, 7, 116, 101, 115, 116, 105, 110, 103]);
    expect([...nested(3, uint(1, 150))]).toEqual([26, 3, 8, 150, 1]);
  });

  test("numbers survive a round trip, timestamps included", () => {
    forAll(
      (random) => ({ field: int(random, 1, 500), value: int(random, 0, Number.MAX_SAFE_INTEGER) }),
      ({ field, value }) => expect(read(uint(field, value)).uint(field)).toBe(value),
    );
  });

  test("a missing flag is told apart from a false one", () => {
    expect(read(flag(1, false)).flag(1)).toBe(false);
    expect(read(flag(1, false)).flag(2)).toBeUndefined();
  });

  test("repeated messages keep their order and the last scalar wins", () => {
    const message = read(concat(text(1, "a"), text(1, "b"), uint(2, 1), uint(2, 9)));
    expect(message.texts(1)).toEqual(["a", "b"]);
    expect(message.uint(2)).toBe(9);
  });

  test("fixed width fields are skipped, not misread", () => {
    const fixed64 = Uint8Array.of(9, 1, 2, 3, 4, 5, 6, 7, 8);
    const fixed32 = Uint8Array.of(21, 1, 2, 3, 4);
    expect(read(concat(fixed64, fixed32, uint(3, 7))).uint(3)).toBe(7);
  });

  test("truncated data throws instead of hanging", () => {
    expect(() => read(bytes(1, new Uint8Array(10)).subarray(0, 5))).toThrow("truncated");
    expect(() => read(Uint8Array.of(8, 255))).toThrow("truncated");
  });
});
