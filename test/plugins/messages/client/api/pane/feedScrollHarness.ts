import { defined } from "@slock/core";
import { createRoot, flush } from "solid-js";
import {
  createFeedScroll,
  type LandTarget,
} from "../../../../../../packages/plugins/src/messages/client/api/pane/scroll/feedScroll";
import { int, type Random } from "../../../../../support/core";
import { CONTAINER_TOP, createScrollFeed } from "./scrollFeedFixture";

export const changes = ["prepend", "append", "grow", "shrink", "resize"] as const;

export const heights = (random: Random, count: number) =>
  Array.from({ length: count }, () => int(random, 8, 200));

export const uniform = (count: number, height: number) =>
  Array.from({ length: count }, () => height);

const disposers: (() => void)[] = [];

export function unmountAll() {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = "";
}

export function mount(rows: number[], viewport: number, isLive = () => true) {
  const fixture = createScrollFeed(rows, viewport);
  const feed = createRoot((dispose) => {
    disposers.push(dispose);
    const controller = createFeedScroll({ isLive });
    controller.attach(fixture.container);
    return controller;
  });
  return {
    feed,
    fixture,
    layout(change: () => void) {
      change();
      feed.settle();
      flush();
    },
    async land(target: LandTarget) {
      feed.land(target);
      await Promise.resolve();
      flush();
    },
    reset() {
      feed.reset();
      flush();
    },
    settle() {
      feed.settle();
      flush();
    },
    maxTop: () => fixture.container.scrollHeight - fixture.container.clientHeight,
    userScroll(top: number) {
      fixture.container.scrollTop = top;
      fixture.container.dispatchEvent(new Event("scroll"));
      fixture.container.dispatchEvent(new Event("scrollend"));
      flush();
    },
  };
}

export type View = ReturnType<typeof mount>;

export function applyChange(view: View, kind: (typeof changes)[number], random: Random) {
  const { fixture } = view;
  view.layout(() => {
    if (kind === "prepend") fixture.prepend(heights(random, int(random, 1, 6)));
    else if (kind === "append") fixture.append(heights(random, int(random, 1, 6)));
    else if (kind === "resize") fixture.resize(int(random, 150, 700));
    else {
      const index = int(random, 0, fixture.rows().length - 1);
      const current = defined(fixture.rows()[index]).getBoundingClientRect().height;
      const next = kind === "grow" ? current + int(random, 1, 120) : current - int(random, 0, 60);
      fixture.setHeight(index, Math.max(8, next));
    }
  });
}

export function topRow(view: View) {
  const group = defined(
    view.fixture.rows().find((row) => row.getBoundingClientRect().bottom > CONTAINER_TOP),
  );
  return { group, offset: view.fixture.offsetOf(group) };
}
