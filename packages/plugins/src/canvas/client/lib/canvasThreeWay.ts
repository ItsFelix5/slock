import { Delta, type Op } from "@slock/ui/editor/quill";
import { longestIncreasing } from "../../protocol/api";

export interface Sides<Value> {
  base: Value;
  local: Value;
  remote: Value;
}

export function mapSides<From, To>(sides: Sides<From>, map: (value: From) => To): Sides<To> {
  return { base: map(sides.base), local: map(sides.local), remote: map(sides.remote) };
}

export function rebase({ base, local, remote }: Sides<Op[]>): Op[] {
  const origin = new Delta(base);
  const mine = origin.diff(new Delta(local));
  const theirs = origin.diff(new Delta(remote));
  return new Delta(local).compose(mine.transform(theirs, true)).ops;
}

export function mergedOrder(ids: Sides<string[]>, kept: { has(id: string): boolean }): string[] {
  const rank = new Map(ids.base.map((id, index) => [id, index]));
  const stayed = longestIncreasing(
    ids.local.map((id) => rank.get(id) ?? null),
    (a, b) => a < b,
  );
  const order = ids.remote.filter((id) => kept.has(id));
  const placed = new Set(order);
  ids.local.forEach((id, index) => {
    if (!kept.has(id) || (placed.has(id) && stayed.has(index))) return;
    if (placed.has(id)) order.splice(order.indexOf(id), 1);
    const previous = ids.local.slice(0, index).findLast((candidate) => placed.has(candidate));
    order.splice(previous === undefined ? 0 : order.indexOf(previous) + 1, 0, id);
    placed.add(id);
  });
  return order;
}
