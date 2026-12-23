import { describe, expect, test } from "bun:test";
import { labelStep, niceScale, percentUp } from "../../../packages/blockkit/src/blocks/chartScale";

describe("niceScale", () => {
  test("rounds the top up to a round tick and keeps zero", () => {
    const scale = niceScale([12, 87, 40]);
    expect(scale.min).toBe(0);
    expect(scale.max).toBe(100);
    expect(scale.ticks).toEqual([0, 25, 50, 75, 100]);
  });

  test("spans negative values", () => {
    const scale = niceScale([-30, 70]);
    expect(scale.min).toBe(-50);
    expect(scale.ticks).toContain(0);
    expect(scale.max).toBeGreaterThanOrEqual(70);
  });

  test("handles all zeros and tiny fractions", () => {
    expect(niceScale([0, 0]).ticks.length).toBeGreaterThan(1);
    const small = niceScale([0.1, 0.35]);
    expect(small.max).toBeGreaterThanOrEqual(0.35);
    expect(small.max).toBeLessThan(1);
  });

  test("maps a value to a percent of the scale", () => {
    expect(percentUp(50, { max: 100, min: 0, ticks: [] })).toBe(50);
    expect(percentUp(0, { max: 50, min: -50, ticks: [] })).toBe(50);
  });
});

describe("labelStep", () => {
  test("shows every label up to 8 categories then thins", () => {
    expect(labelStep(8)).toBe(1);
    expect(labelStep(9)).toBe(2);
    expect(labelStep(20)).toBe(3);
  });
});
