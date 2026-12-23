import type { Message } from "@slock/types";
import { createEffect, untrack } from "solid-js";
import { nextFeedLoad } from "../../../lib/feedLoadDecision";
import type { ScrollDirection } from "../../../lib/scrollMath";

export function createFeedPagination(deps: {
  scroller: () => HTMLElement | undefined;
  ready: () => boolean;
  loaded: () => readonly Message[] | undefined;
  busy: () => boolean;
  canLoadOlder: () => boolean;
  canLoadNewer: () => boolean;
  loadOlder: () => void;
  loadNewer: () => void;
  settle: () => void;
}) {
  let extentAtLayoutLoad: string | undefined;
  let lastLoad: ScrollDirection | undefined;

  // Not the row count: grouping can fold a whole page into an existing row
  const extent = () => {
    const list = deps.loaded() ?? [];
    return `${list.length} ${list[0]?.ts} ${list.at(-1)?.ts}`;
  };

  function check(direction: ScrollDirection | undefined) {
    const el = deps.scroller();
    if (!(el && deps.ready()) || deps.busy()) return;
    const load = nextFeedLoad({
      availability: { canLoadNewer: deps.canLoadNewer(), canLoadOlder: deps.canLoadOlder() },
      direction,
      lastLoad,
      metrics: el,
      extent: extent(),
      extentAtLayoutLoad,
    });
    if (!load) return;
    if (!direction) extentAtLayoutLoad = extent();
    lastLoad = load;
    if (load === "older") deps.loadOlder();
    else deps.loadNewer();
  }

  createEffect(
    () => [deps.ready(), deps.busy(), extent()],
    () =>
      void untrack(() => {
        deps.settle();
        check(undefined);
      }),
  );

  return {
    check,
    reset() {
      extentAtLayoutLoad = undefined;
      lastLoad = undefined;
    },
  };
}
