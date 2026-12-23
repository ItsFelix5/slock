import { defined } from "@slock/core";
import { isTs } from "@slock/slack";
import type { Ts } from "@slock/types";
import { firstIndexWhere } from "../../../lib/scrollMath";
import { findGroup, groupRow, leadOf } from "./feedDom";

export const maxScrollTop = (scroller: HTMLElement) =>
  Math.max(0, scroller.scrollHeight - scroller.clientHeight);

export const bottomInset = (scroller: HTMLElement) =>
  Number.parseFloat(getComputedStyle(scroller).paddingBottom) || 0;

const SEEN_SLACK_PX = 2;

export function newestSeenTs(scroller: HTMLElement, groups: HTMLElement[]): Ts | undefined {
  const rowAt = (index: number) => groupRow(defined(groups[index]));
  const visibleBottom =
    scroller.getBoundingClientRect().bottom - bottomInset(scroller) + SEEN_SLACK_PX;
  const below = firstIndexWhere(
    groups.length,
    (i) => defined(rowAt(i)).getBoundingClientRect().bottom > visibleBottom,
  );
  const ts = below > 0 ? rowAt(below - 1)?.dataset.messageTs : undefined;
  return ts !== undefined && isTs(ts) ? ts : undefined;
}

const contentTop = (scroller: HTMLElement, node: HTMLElement) =>
  scroller.scrollTop + node.getBoundingClientRect().top - scroller.getBoundingClientRect().top;

export function alignedTop(scroller: HTMLElement, ts: string, align: "start" | "center") {
  const group = findGroup(scroller, ts);
  if (!group) return;
  const { height } = group.getBoundingClientRect();
  if (align === "center" && height < scroller.clientHeight)
    return contentTop(scroller, group) - (scroller.clientHeight - height) / 2;
  return contentTop(scroller, leadOf(group));
}

export function offsetTop(scroller: HTMLElement, ts: string, offset: number) {
  const group = findGroup(scroller, ts);
  return group ? contentTop(scroller, group) - offset : undefined;
}

export function revealTop(scroller: HTMLElement, ts: string) {
  const group = findGroup(scroller, ts);
  if (!group) return;
  const top = contentTop(scroller, group);
  const bottom = top + group.getBoundingClientRect().height;
  const visibleBottom = scroller.scrollTop + scroller.clientHeight - bottomInset(scroller);
  const above = top < scroller.scrollTop;
  const below = bottom > visibleBottom;
  if (above && below) return scroller.scrollTop;
  if (above) return top;
  return below ? Math.min(top, scroller.scrollTop + bottom - visibleBottom) : scroller.scrollTop;
}
