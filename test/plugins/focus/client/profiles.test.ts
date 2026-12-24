import { describe, expect, test } from "bun:test";
import {
  DND_PROFILE,
  minutesLeft,
  parseProfiles,
} from "../../../../packages/plugins/src/focus/client/profiles";

const at = (day: number, hours: number, minutes: number) =>
  new Date(2026, 0, 4 + day, hours, minutes);

describe("minutesLeft", () => {
  const workdays = { days: [1, 2, 3, 4, 5], end: "17:00", start: "09:00" };

  test("counts down inside the window", () => {
    expect(minutesLeft(workdays, at(1, 9, 0))).toBe(480);
    expect(minutesLeft(workdays, at(1, 16, 30))).toBe(30);
  });

  test("is zero outside the window and on other days", () => {
    expect(minutesLeft(workdays, at(1, 8, 59))).toBe(0);
    expect(minutesLeft(workdays, at(1, 17, 0))).toBe(0);
    expect(minutesLeft(workdays, at(0, 10, 0))).toBe(0);
  });

  test("a window past midnight belongs to the day it started", () => {
    const night = { days: [5], end: "07:00", start: "22:00" };
    expect(minutesLeft(night, at(5, 23, 0))).toBe(480);
    expect(minutesLeft(night, at(6, 6, 0))).toBe(60);
    expect(minutesLeft(night, at(5, 6, 0))).toBe(0);
    expect(minutesLeft(night, at(6, 23, 0))).toBe(0);
  });

  test("an empty window never runs", () => {
    expect(minutesLeft({ days: [1], end: "09:00", start: "09:00" }, at(1, 9, 0))).toBe(0);
  });
});

describe("parseProfiles", () => {
  test("keeps valid profiles and drops broken ones", () => {
    const broken = { ...DND_PROFILE, overrides: { vip: "loud" } };
    expect(parseProfiles([DND_PROFILE, broken, "x"])).toEqual([DND_PROFILE]);
  });

  test("rejects non-arrays", () => {
    expect(parseProfiles({})).toBeUndefined();
  });
});
