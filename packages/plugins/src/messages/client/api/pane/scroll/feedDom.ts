import { service } from "@slock/core/solid";
import { isTs } from "@slock/slack";
import type { Ts } from "@slock/types";

const env = service("env");

const GROUP = "message-row-group";
const DIVIDER = "message-divider";
const FLASH_CLASS = "message-flash";
const FLASH_MS = 1500;

interface GroupCache {
  groups: HTMLElement[] | undefined;
  observer: MutationObserver;
}

const groupCaches = new WeakMap<HTMLElement, GroupCache>();

function groupCacheOf(scroller: HTMLElement) {
  const found = groupCaches.get(scroller);
  if (found) return found;
  const cache: GroupCache = {
    groups: undefined,
    observer: new MutationObserver(() => {
      cache.groups = undefined;
    }),
  };
  cache.observer.observe(scroller, { childList: true });
  groupCaches.set(scroller, cache);
  return cache;
}

export function feedGroups(scroller: HTMLElement) {
  const cache = groupCacheOf(scroller);
  if (cache.observer.takeRecords().length > 0) cache.groups = undefined;
  cache.groups ??= [...scroller.children].filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement && child.classList.contains(GROUP),
  );
  return cache.groups;
}

export function groupRow(group: HTMLElement) {
  return group.querySelector<HTMLElement>("[data-message-ts]");
}

export function groupTs(group: HTMLElement): Ts | undefined {
  const ts = groupRow(group)?.dataset.messageTs;
  return ts !== undefined && isTs(ts) ? ts : undefined;
}

export function findGroup(scroller: HTMLElement, ts: string) {
  const escaped = CSS.escape(ts);
  const row = scroller.querySelector(
    `[data-message-ts="${escaped}"], [data-grouped-ts~="${escaped}"]`,
  );
  return row?.closest<HTMLElement>(`.${GROUP}`) ?? null;
}

export function leadOf(group: HTMLElement) {
  const previous = group.previousElementSibling;
  return previous instanceof HTMLElement && previous.classList.contains(DIVIDER) ? previous : group;
}

export function flashGroup(group: HTMLElement) {
  group.classList.add(FLASH_CLASS);
  env.setTimeout(() => group.classList.remove(FLASH_CLASS), FLASH_MS);
}
