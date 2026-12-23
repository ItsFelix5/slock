import {
  distanceFromBottom,
  historyLoadOnScroll,
  historyLoadToFillViewport,
  type ScrollDirection,
  type ScrollMetrics,
} from "./scrollMath";

export interface FeedLoadInput {
  availability: { canLoadNewer: boolean; canLoadOlder: boolean };
  direction: ScrollDirection | undefined;
  lastLoad: ScrollDirection | undefined;
  metrics: ScrollMetrics;
  extent: string;
  extentAtLayoutLoad: string | undefined;
}

const BOTTOM_PX = 2;

function layoutLoad({ availability, lastLoad, metrics }: FeedLoadInput) {
  if (availability.canLoadNewer && distanceFromBottom(metrics) <= BOTTOM_PX) return "newer";
  const edge =
    historyLoadOnScroll({ ...availability, direction: undefined, metrics }) ??
    historyLoadOnScroll({ ...availability, direction: "newer", metrics });
  if (edge && (lastLoad === undefined || edge === lastLoad)) return edge;
  return historyLoadToFillViewport(metrics, availability);
}

export function nextFeedLoad(input: FeedLoadInput): ScrollDirection | undefined {
  if (input.direction)
    return historyLoadOnScroll({
      ...input.availability,
      direction: input.direction,
      metrics: input.metrics,
    });
  if (input.extent === input.extentAtLayoutLoad) return;
  return layoutLoad(input);
}
