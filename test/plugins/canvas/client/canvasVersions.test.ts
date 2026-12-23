import { afterEach, describe, expect, test } from "bun:test";
import { setClockSource } from "@slock/core";
import type { CanvasVersion } from "@slock/types";
import {
  groupVersionsByDay,
  olderVersion,
  versionClock,
  versionTime,
} from "../../../../packages/plugins/src/canvas/client/lib/canvasVersions";
import { uid } from "../../../support/slack";

const local = (month: number, day: number, hour = 12, minute = 0) =>
  new Date(2024, month, day, hour, minute).getTime();

const version = (createdMs: number, sequence: number): CanvasVersion => ({
  authorId: uid("U1"),
  commentOnly: false,
  createdMs,
  sequence,
  versionId: `v${sequence}`,
});

afterEach(() => setClockSource(() => true));

describe("version clock", () => {
  test("follows the clock setting", () => {
    const afternoon = version(local(4, 3, 13, 5), 1);
    expect(versionClock(afternoon)).toBe("13:05");
    setClockSource(() => false);
    expect(versionClock(afternoon)).toBe("1:05 PM");
  });

  test("the full time starts with the date", () => {
    const afternoon = version(local(4, 3, 13, 5), 1);
    expect(versionTime(afternoon)).toMatch(/^.+, 13:05$/);
    setClockSource(() => false);
    expect(versionTime(afternoon)).toMatch(/^.+, 1:05 PM$/);
  });
});

describe("grouping by day", () => {
  const now = local(5, 10, 15);

  test("names today and yesterday, then dates", () => {
    const groups = groupVersionsByDay(
      [
        version(local(5, 10, 14), 5),
        version(local(5, 10, 9), 4),
        version(local(5, 9, 23, 59), 3),
        version(local(5, 3), 2),
        version(local(5, 3, 8), 1),
      ],
      now,
    );
    expect(groups.map((group) => group.label).slice(0, 2)).toEqual(["Today", "Yesterday"]);
    expect(groups.map((group) => group.versions.map((entry) => entry.sequence))).toEqual([
      [5, 4],
      [3],
      [2, 1],
    ]);
    expect(groups[2]?.label).not.toBe("Today");
  });

  test("no versions is no groups", () => {
    expect(groupVersionsByDay([], now)).toEqual([]);
  });
});

describe("older version", () => {
  const newest = version(30, 3);
  const middle = version(20, 2);
  const oldest = version(10, 1);
  const list = [newest, middle, oldest];

  test("is the next one in the list", () => {
    expect(olderVersion(list, newest)).toBe(middle);
    expect(olderVersion(list, middle)).toBe(oldest);
  });

  test("the oldest has none", () => {
    expect(olderVersion(list, oldest)).toBeUndefined();
  });

  test("a version outside the list has none", () => {
    expect(olderVersion(list, version(5, 9))).toBeUndefined();
  });
});
