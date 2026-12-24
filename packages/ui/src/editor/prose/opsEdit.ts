import { type Attributes, NEWLINE_SPLIT_RE, type Op, opLength, sliceOps } from "./opList";
import { BLOCK_EMBEDS } from "./schema";

const LINE_NAMES = ["list", "indent", "listOffset", "blockquote", "code-block", "header"];
const ALONE_FORMATS = ["header", "container", "context", "code-block"];

export function totalLength(ops: readonly Op[]): number {
  return ops.reduce((sum, op) => sum + opLength(op), 0);
}

export function concatOps(...parts: (readonly Op[])[]): Op[] {
  const out: Op[] = [];
  for (const part of parts) {
    for (const op of part) {
      const last = out.at(-1);
      const same =
        typeof op.insert === "string" &&
        typeof last?.insert === "string" &&
        JSON.stringify(last.attributes ?? null) === JSON.stringify(op.attributes ?? null);
      if (same && last) out[out.length - 1] = { ...last, insert: `${last.insert}${op.insert}` };
      else out.push(op);
    }
  }
  return out;
}

export function insertAt(ops: readonly Op[], index: number, inserted: readonly Op[]): Op[] {
  const end = totalLength(ops);
  return concatOps(sliceOps(ops, 0, index), inserted, sliceOps(ops, index, end));
}

export function deleteRange(ops: readonly Op[], index: number, length: number): Op[] {
  const end = totalLength(ops);
  return concatOps(sliceOps(ops, 0, index), sliceOps(ops, index + length, end));
}

export function withAttribute(attributes: Attributes | undefined, name: string, value: unknown) {
  const { [name]: _removed, ...rest } = attributes ?? {};
  return value ? { ...rest, [name]: value } : rest;
}

function mapRange(ops: readonly Op[], index: number, length: number, change: (op: Op) => Op) {
  const end = totalLength(ops);
  return concatOps(
    sliceOps(ops, 0, index),
    sliceOps(ops, index, index + length).map(change),
    sliceOps(ops, index + length, end),
  );
}

export function formatInline(
  ops: readonly Op[],
  index: number,
  length: number,
  name: string,
  value: unknown,
): Op[] {
  return mapRange(ops, index, length, (op) =>
    op.insert === "\n" || (typeof op.insert === "string" && !op.insert.replaceAll("\n", ""))
      ? op
      : { ...op, attributes: withAttribute(op.attributes, name, value) },
  );
}

export function lineFormatAttributes(
  attributes: Attributes | undefined,
  name: string,
  value: unknown,
  custom: readonly string[],
): Attributes {
  let next = withAttribute(attributes, name, value);
  const drop = (...names: string[]) => {
    for (const dropped of names) next = withAttribute(next, dropped, false);
  };
  const alone = [...ALONE_FORMATS, ...custom];
  if (!value) {
    if (name === "list") drop("indent", "listOffset");
    return next;
  }
  if (name === "list") drop(...alone);
  else if (name === "blockquote") drop(...alone);
  else if (alone.includes(name)) {
    drop(...LINE_NAMES, ...alone.filter((other) => other !== name));
    next = withAttribute(next, name, value);
  }
  return next;
}

export function formatLines(
  ops: readonly Op[],
  index: number,
  length: number,
  change: (attributes: Attributes | undefined) => Attributes,
): Op[] {
  const out: Op[] = [];
  const last = Math.max(index, index + length - 1);
  let at = 0;
  let lineStart = 0;
  for (const op of ops) {
    if (typeof op.insert !== "string") {
      out.push(op);
      at += 1;
      if (BLOCK_EMBEDS.includes(Object.keys(op.insert)[0] ?? "")) lineStart = at;
      continue;
    }
    for (const part of op.insert.split(NEWLINE_SPLIT_RE).filter(Boolean)) {
      if (part === "\n") {
        const hit = at >= index && lineStart <= last;
        out.push({ attributes: hit ? change(op.attributes) : op.attributes, insert: part });
        lineStart = at + 1;
      } else out.push({ ...op, insert: part });
      at += part.length;
    }
  }
  return concatOps(out);
}

export function formatLineWith(
  ops: readonly Op[],
  index: number,
  length: number,
  name: string,
  value: unknown,
  custom: readonly string[],
): Op[] {
  return formatLines(ops, index, length, (attributes) =>
    lineFormatAttributes(attributes, name, value, custom),
  );
}
