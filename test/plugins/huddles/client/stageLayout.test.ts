import { describe, expect, test } from "bun:test";
import {
  gridRects,
  stageRects,
  type TileRect,
} from "../../../../packages/plugins/src/huddles/client/views/stageLayout";
import { forAll, int } from "../../../support/core";

const overlaps = (a: TileRect, b: TileRect) =>
  a.left < b.left + b.width - 0.01 &&
  b.left < a.left + a.width - 0.01 &&
  a.top < b.top + b.height - 0.01 &&
  b.top < a.top + a.height - 0.01;

describe("stage layout", () => {
  test("tiles never overlap or leave the stage", () => {
    forAll(
      (random) => ({
        count: int(random, 1, 60),
        height: int(random, 200, 1400),
        width: int(random, 300, 2600),
      }),
      ({ count, height, width }) => {
        const rects = gridRects(count, width, height);
        expect(rects).toHaveLength(count);
        for (const [index, rect] of rects.entries()) {
          expect(rect.left).toBeGreaterThanOrEqual(-0.01);
          expect(rect.top).toBeGreaterThanOrEqual(-0.01);
          expect(rect.left + rect.width).toBeLessThanOrEqual(width + 0.01);
          expect(rect.top + rect.height).toBeLessThanOrEqual(height + 0.01);
          expect(rects.slice(index + 1).some((other) => overlaps(rect, other))).toBe(false);
        }
      },
      100,
    );
  });

  test("one person fills the stage's smaller side", () => {
    expect(gridRects(1, 1600, 900)).toEqual([{ height: 900, left: 0, top: 0, width: 1600 }]);
  });

  test("a focused tile gets the room and the rest a strip below it", () => {
    const rects = stageRects(["screen", "a", "b"], "screen", 1000, 800);
    const main = rects.get("screen");
    expect(main).toMatchObject({ left: 0, top: 0, width: 1000 });
    expect(rects.get("a")?.top).toBeGreaterThan(main?.height ?? 0);
  });

  test("a focused tile alone takes everything", () => {
    expect(stageRects(["screen"], "screen", 1000, 800).get("screen")?.height).toBe(800);
  });
});
