import { afterEach, describe, expect, test } from "bun:test";
import { forAll, int, pick } from "../../../../../support/core";
import { stamp } from "../../../../../support/slack";
import {
  applyChange,
  changes,
  heights,
  mount,
  topRow,
  uniform,
  unmountAll,
} from "./feedScrollHarness";

afterEach(unmountAll);

describe("following the bottom", () => {
  test("stays at the bottom through any layout change", () => {
    forAll(
      (random) => ({
        random,
        rows: heights(random, int(random, 5, 40)),
        sequence: Array.from({ length: int(random, 1, 12) }, () => pick(random, changes)),
        viewport: int(random, 150, 700),
      }),
      ({ random, rows, sequence, viewport }) => {
        const view = mount(rows, viewport);
        view.settle();
        for (const kind of sequence) {
          applyChange(view, kind, random);
          expect(view.fixture.container.scrollTop).toBe(Math.max(0, view.maxTop()));
        }
      },
      80,
    );
  });

  test("a user scroll away stops following", () => {
    const view = mount(uniform(30, 60), 300);
    view.settle();
    view.userScroll(view.maxTop() - 400);
    const before = view.fixture.container.scrollTop;
    view.layout(() => view.fixture.append([100, 100]));
    expect(view.fixture.container.scrollTop).toBe(before);
    expect(view.feed.atBottom()).toBe(false);
  });

  test("scrolling back to the bottom resumes following", () => {
    const view = mount(uniform(30, 60), 300);
    view.settle();
    view.userScroll(100);
    view.userScroll(view.maxTop());
    view.layout(() => view.fixture.append([100]));
    expect(view.fixture.container.scrollTop).toBe(view.maxTop());
  });

  test("scrolling to the end of a partial feed does not chase new pages", () => {
    const view = mount(uniform(5, 100), 200, () => false);
    view.settle();
    view.feed.scrollEdge("end");
    const before = view.maxTop();
    view.layout(() => view.fixture.append([300]));
    expect(view.fixture.container.scrollTop).toBe(before);
  });

  test("a feed that is not live never follows", async () => {
    const view = mount(uniform(5, 100), 200, () => false);
    await view.land({ align: "start", at: "row", ts: stamp("0") });
    view.layout(() => view.fixture.append([300]));
    expect(view.fixture.container.scrollTop).toBe(0);
  });
});

describe("holding position", () => {
  test("the top row keeps its offset through changes above it", () => {
    forAll(
      (random) => ({ random, scrollTo: int(random, 100, 1800) }),
      ({ random, scrollTo }) => {
        const view = mount(uniform(40, 60), 300);
        view.settle();
        view.userScroll(scrollTo);
        const { group, offset } = topRow(view);
        view.layout(() => view.fixture.prepend(heights(random, int(random, 1, 5))));
        expect(view.fixture.offsetOf(group)).toBeCloseTo(offset, 0);
        view.layout(() => view.fixture.setHeight(0, int(random, 8, 400)));
        expect(view.fixture.offsetOf(group)).toBeCloseTo(offset, 0);
      },
      80,
    );
  });

  test("a prepend mid-gesture never moves the rows on screen", () => {
    const view = mount(uniform(40, 60), 300);
    view.settle();
    view.fixture.container.scrollTop = 500;
    view.fixture.container.dispatchEvent(new Event("scroll"));
    const { group, offset } = topRow(view);
    view.layout(() => view.fixture.prepend(uniform(30, 60)));
    expect(view.fixture.offsetOf(group)).toBeCloseTo(offset, 0);
  });

  test("a scroll and a prepend in the same frame keep the scrolled position", () => {
    const view = mount(uniform(40, 60), 300);
    view.settle();
    view.fixture.container.scrollTop = 500;
    view.fixture.container.dispatchEvent(new Event("scroll"));
    view.fixture.container.scrollTop = 560;
    const { group, offset } = topRow(view);
    view.fixture.prepend(uniform(30, 60));
    view.settle();
    expect(view.fixture.offsetOf(group)).toBeCloseTo(offset, 0);
  });

  test("the scroll event from our own landing write keeps following the bottom", async () => {
    const view = mount(uniform(40, 60), 300);
    await view.land({ at: "bottom" });
    view.fixture.container.dispatchEvent(new Event("scroll"));
    view.layout(() => view.fixture.prepend(uniform(20, 60)));
    expect(view.fixture.container.scrollTop).toBe(view.maxTop());
  });

  test("resizing the pane keeps the top row in place", () => {
    const view = mount(uniform(40, 60), 300);
    view.settle();
    view.userScroll(500);
    const { group, offset } = topRow(view);
    view.layout(() => view.fixture.resize(500));
    expect(view.fixture.offsetOf(group)).toBeCloseTo(offset, 0);
  });
});
