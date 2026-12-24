import { isRecord } from "@slock/core";

export type Variant = { sig: string; value: unknown };

const ALIGN: Record<string, number> = {
  b: 4,
  d: 8,
  g: 1,
  i: 4,
  n: 2,
  o: 4,
  q: 2,
  s: 4,
  t: 8,
  u: 4,
  v: 1,
  x: 8,
  y: 1,
};

export function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error("dbus: expected a list");
  return value;
}

export function isVariant(value: unknown): value is Variant {
  return isRecord(value) && typeof value.sig === "string";
}

function end(sig: string, at: number): number {
  const c = sig[at];
  if (c === "a") return end(sig, at + 1);
  if (c !== "(" && c !== "{") return at + 1;
  let depth = 0;
  for (let i = at; i < sig.length; i++) {
    if (sig[i] === "(" || sig[i] === "{") depth++;
    if (sig[i] === ")" || sig[i] === "}") depth--;
    if (depth === 0) return i + 1;
  }
  throw new Error(`dbus: bad signature ${sig}`);
}

export function split(sig: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < sig.length; ) {
    const next = end(sig, i);
    out.push(sig.slice(i, next));
    i = next;
  }
  return out;
}

export function alignOf(sig: string): number {
  const c = sig[0] ?? "y";
  if (c === "(" || c === "{") return 8;
  return ALIGN[c] ?? 4;
}
