import { afterEach, describe, expect, test } from "bun:test";
import { defined } from "@slock/core";
import { stamp } from "../../../../../support/slack";
import { mount, topRow, uniform, unmountAll } from "./feedScrollHarness";

afterEach(unmountAll);

describe("plain scrolling", () => {
  test("never writes scrollTop back while nothing shifts", () => {
    const view = mount(uniform(80, 61.3), 300);
    view.settle();
    for (let top = 40; top < 3000; top += 37.7) {
      view.fixture.container.scrollTop = top;
      const writes = view.fixture.writes();
      view.fixture.container.dispatchEvent(new Event("scroll"));
      expect(view.fixture.writes()).toBe(writes);
    }
  });

  test("corrections are relative so a running scroll keeps its momentum", async () => {
    const view = mount(uniform(40, 60), 300);
    await view.land({ at: "bottom" });
    view.userScroll(500);
    const absolute = view.fixture.absoluteWrites();
    view.layout(() => view.fixture.prepend(uniform(10, 60)));
    view.layout(() => view.fixture.setHeight(12, 200));
    view.feed.scrollEdge("end");
    view.layout(() => view.fixture.append([80]));
    expect(view.fixture.container.scrollTop).toBe(view.maxTop());
    expect(view.fixture.absoluteWrites()).toBe(absolute);
  });

  test("a nudge within the bottom slack is not snapped back", () => {
    const view = mount(uniform(30, 60), 300);
    view.settle();
    for (const distance of [1, 2]) {
      view.userScroll(view.maxTop() - distance);
      expect(view.fixture.container.scrollTop).toBe(view.maxTop() - distance);
    }
    view.layout(() => view.fixture.append([100]));
    expect(view.fixture.container.scrollTop).toBe(view.maxTop());
  });
});

describe("landing", () => {
  test("a row target stays pinned while rows above it change", async () => {
    const view = mount(uniform(40, 60), 300);
    await view.land({ align: "start", at: "row", ts: stamp("20") });
    const target = defined(view.fixture.rows()[20]);
    expect(view.fixture.offsetOf(target)).toBe(0);
    view.layout(() => view.fixture.setHeight(3, 500));
    expect(view.fixture.offsetOf(target)).toBe(0);
    view.layout(() => view.fixture.prepend([200]));
    expect(view.fixture.offsetOf(target)).toBe(0);
  });

  test("a user scroll releases the pin", async () => {
    const view = mount(uniform(40, 60), 300);
    await view.land({ align: "start", at: "row", ts: stamp("20") });
    view.userScroll(view.fixture.container.scrollTop + 100);
    const target = defined(view.fixture.rows()[20]);
    const offset = view.fixture.offsetOf(target);
    view.layout(() => view.fixture.setHeight(30, 500));
    expect(view.fixture.offsetOf(target)).toBe(offset);
  });

  test("a target row that mounts after the landing is reached once it renders", async () => {
    const view = mount(uniform(40, 60), 300);
    await view.land({ align: "start", at: "row", ts: stamp("40") });
    expect(view.feed.ready()).toBe(true);
    view.layout(() => view.fixture.prepend([60]));
    const [row] = view.fixture.rows();
    expect(view.fixture.offsetOf(defined(row))).toBe(0);
  });

  test("an offset target restores the remembered position", async () => {
    const view = mount(uniform(40, 60), 300);
    await view.land({ at: "offset", offset: 25, ts: stamp("10") });
    expect(view.fixture.offsetOf(defined(view.fixture.rows()[10]))).toBe(25);
  });

  test("reset hides the list until the next landing", async () => {
    const view = mount([100, 100, 100], 200);
    await view.land({ at: "bottom" });
    expect(view.feed.ready()).toBe(true);
    view.reset();
    expect(view.feed.ready()).toBe(false);
  });
});

describe("hidden panes", () => {
  test("a hidden pane is never at the bottom", () => {
    const view = mount(uniform(40, 60), 300);
    view.settle();
    expect(view.feed.atBottom()).toBe(true);
    view.layout(() => view.fixture.resize(0));
    expect(view.feed.atBottom()).toBe(false);
    view.layout(() => view.fixture.resize(300));
    expect(view.feed.atBottom()).toBe(true);
  });

  test("the position survives the browser resetting scrollTop while hidden", () => {
    const view = mount(uniform(40, 60), 300);
    view.settle();
    view.userScroll(500);
    const { group, offset } = topRow(view);
    view.layout(() => view.fixture.resize(0));
    view.fixture.container.scrollTop = 0;
    view.layout(() => view.fixture.resize(300));
    expect(view.fixture.offsetOf(group)).toBeCloseTo(offset, 0);
  });
});
