import { Mark, type Node, type Schema } from "prosemirror-model";
import { safeUrl } from "../../safeUrl";
import { parseTagColor } from "../../tag/tagColors";
import { type Attributes, type Op, OpList } from "./opList";
import { BLOCK_EMBEDS, type EditorSchema, INLINE_EMBEDS, parseListKind } from "./schema";

export function markAttributes(marks: readonly Mark[]): Attributes {
  const attrs: Attributes = {};
  for (const mark of marks) {
    const { name } = mark.type;
    if (name === "link") {
      attrs.link = mark.attrs.href;
      if (mark.attrs.link_button) attrs.link_button = true;
    } else if (name === "tag") attrs.tag = mark.attrs.color;
    else attrs[name] = true;
  }
  return attrs;
}

function lineAttributes(line: Node): Attributes {
  return Object.fromEntries(Object.entries(line.attrs).filter(([, value]) => value));
}

export function docToOps(doc: Node): Op[] {
  const out = new OpList();
  doc.forEach((child) => {
    if (child.type.name === "blockEmbed") {
      out.insert({ [child.attrs.kind]: child.attrs.value });
      return;
    }
    child.forEach((inline) => {
      const attributes = markAttributes(inline.marks);
      if (inline.isText) out.insert(inline.text ?? "", attributes);
      else out.insert({ [inline.attrs.kind]: inline.attrs.value }, attributes);
    });
    out.insert("\n", lineAttributes(child));
  });
  return out.ops;
}

function marksFor(schema: Schema, attributes: Attributes | undefined): readonly Mark[] {
  const marks: Mark[] = [];
  for (const [name, value] of Object.entries(attributes ?? {})) {
    const type = schema.marks[name];
    if (!(type && value)) continue;
    if (name === "link") {
      const href = typeof value === "string" ? safeUrl(value) : undefined;
      if (href) marks.push(type.create({ href, link_button: !!attributes?.link_button }));
    } else if (name === "tag") {
      const color = parseTagColor(value);
      if (color) marks.push(type.create({ color }));
    } else marks.push(type.create());
  }
  return Mark.setFrom(marks);
}

function lineAttrsFor(lineFormats: string[], attributes: Attributes | undefined): Attributes {
  const attrs: Attributes = {};
  for (const name of lineFormats) {
    const value = attributes?.[name];
    if (value === undefined) continue;
    if (name === "list") attrs[name] = parseListKind(value);
    else if (name === "indent" || name === "header" || name === "listOffset")
      attrs[name] = Number(value) || 0;
    else attrs[name] = !!value;
  }
  return attrs;
}

export function opsToDoc(
  { formats, lineFormats, nodes, schema }: EditorSchema,
  ops: readonly Op[],
): Node {
  const children: Node[] = [];
  let inline: Node[] = [];
  const endLine = (attributes?: Attributes) => {
    children.push(nodes.line.create(lineAttrsFor(lineFormats, attributes), inline));
    inline = [];
  };
  for (const op of ops) {
    if (typeof op.insert === "string") {
      const parts = op.insert.split("\n");
      parts.forEach((text, i) => {
        if (text) inline.push(schema.text(text, marksFor(schema, op.attributes)));
        if (i < parts.length - 1) endLine(op.attributes);
      });
      continue;
    }
    const [kind, value] = Object.entries(op.insert)[0] ?? [];
    if (!(kind && formats.has(kind))) continue;
    if (INLINE_EMBEDS.includes(kind)) {
      inline.push(nodes.embed.create({ kind, value }, undefined, marksFor(schema, op.attributes)));
    } else if (BLOCK_EMBEDS.includes(kind)) {
      if (inline.length) endLine();
      children.push(nodes.blockEmbed.create({ kind, value }));
    }
  }
  if (inline.length || children.at(-1)?.type.name !== "line") endLine();
  return nodes.doc.create(undefined, children);
}
