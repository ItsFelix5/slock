export const NEWLINE_SPLIT_RE = /(\n)/;

export type Attributes = Record<string, unknown>;

export interface Op {
  insert: string | Record<string, unknown>;
  attributes?: Attributes;
}

function sameAttributes(a: Attributes | undefined, b: Attributes | undefined) {
  const left = Object.entries(a ?? {});
  return (
    left.length === Object.keys(b ?? {}).length && left.every(([key, value]) => b?.[key] === value)
  );
}

export function opLength(op: Op): number {
  return typeof op.insert === "string" ? op.insert.length : 1;
}

export class OpList {
  readonly ops: Op[] = [];

  insert(insert: Op["insert"], attributes?: Attributes) {
    const attrs = attributes && Object.keys(attributes).length ? attributes : undefined;
    const last = this.ops.at(-1);
    if (
      typeof insert === "string" &&
      typeof last?.insert === "string" &&
      sameAttributes(last.attributes, attrs)
    ) {
      last.insert += insert;
      return;
    }
    this.ops.push(attrs ? { attributes: attrs, insert } : { insert });
  }
}

export function sliceOps(ops: readonly Op[], start: number, end: number): Op[] {
  const out = new OpList();
  let at = 0;
  for (const op of ops) {
    if (at >= end) break;
    const length = opLength(op);
    const from = Math.max(start - at, 0);
    const to = Math.min(end - at, length);
    if (from < to) {
      out.insert(
        typeof op.insert === "string" ? op.insert.slice(from, to) : op.insert,
        op.attributes,
      );
    }
    at += length;
  }
  return out.ops;
}
