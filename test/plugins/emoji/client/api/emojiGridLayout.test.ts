import { describe, expect, test } from "bun:test";
import {
  EMOJI_COLUMNS,
  gridHeight,
  moveInGrid,
  ROW_HEIGHT,
  scrollTopToReveal,
  visibleRows,
} from "../../../../../packages/plugins/src/emoji/client/api/emojiGridLayout";
import { forAll, int } from "../../../../support/core";

const VIEWPORT = 300;
const items = (count: number) => Array.from({ length: count }, (_, index) => index);

describe("gridHeight", () => {
  test("nothing to show has no height", () => {
    expect(gridHeight(0)).toBe(0);
  });

  test("a partial row still takes a full row", () => {
    expect(gridHeight(EMOJI_COLUMNS + 1)).toBe(ROW_HEIGHT * 2);
  });
});

describe("visibleRows", () => {
  test("covers the viewport at any scroll position without rendering everything", () => {
    forAll(
      (random) => ({ at: random(), count: int(random, 1, 2000) }),
      ({ at, count }) => {
        const scrollTop = at * Math.max(0, gridHeight(count) - VIEWPORT);
        const rows = visibleRows(items(count), scrollTop, VIEWPORT);
        const last = rows.at(-1);
        expect(rows[0]?.top).toBeLessThanOrEqual(scrollTop);
        expect((last?.top ?? 0) + ROW_HEIGHT).toBeGreaterThanOrEqual(
          Math.min(gridHeight(count), scrollTop + VIEWPORT),
        );
        expect(rows.length).toBeLessThan(24);
      },
    );
  });

  test("rows know which emoji they start at", () => {
    const rows = visibleRows(items(20), 0, VIEWPORT);
    expect(rows.map((row) => row.startIndex)).toEqual([0, 8, 16]);
    expect(rows[2]?.entries).toEqual([16, 17, 18, 19]);
  });
});

describe("moveInGrid", () => {
  test("down into a short row lands on its last emoji", () => {
    expect(moveInGrid(10, "down", 5)).toBe(9);
  });

  test("down from the last row stays put", () => {
    expect(moveInGrid(10, "down", 9)).toBeUndefined();
  });

  test("left and right stop at the ends", () => {
    expect(moveInGrid(10, "right", 4)).toBe(5);
    expect(moveInGrid(10, "left", 0)).toBeUndefined();
    expect(moveInGrid(10, "right", 9)).toBeUndefined();
  });

  test("up from the first row leaves the grid", () => {
    expect(moveInGrid(10, "up", 3)).toBeUndefined();
    expect(moveInGrid(20, "up", 12)).toBe(4);
  });

  test("an empty grid has nowhere to go", () => {
    expect(moveInGrid(0, "down", 0)).toBeUndefined();
  });
});

describe("scrollTopToReveal", () => {
  test("a visible row does not scroll", () => {
    expect(scrollTopToReveal(9, 10, VIEWPORT)).toBe(10);
  });

  test("the row ends up fully inside the viewport", () => {
    forAll(
      (random) => ({
        from: int(random, 0, 8000),
        index: int(random, 0, 1999),
      }),
      ({ from, index }) => {
        const target = scrollTopToReveal(index, from, VIEWPORT);
        const top = Math.floor(index / EMOJI_COLUMNS) * ROW_HEIGHT;
        expect(top).toBeGreaterThanOrEqual(target);
        expect(top + ROW_HEIGHT).toBeLessThanOrEqual(target + VIEWPORT);
      },
    );
  });
});
