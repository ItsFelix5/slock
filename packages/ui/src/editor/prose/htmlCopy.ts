import { domToMarkdown } from "../../markdown";
import { embedSpec } from "./embeds";
import { type Attributes, NEWLINE_SPLIT_RE, type Op, OpList } from "./opList";
import { BLOCK_EMBEDS } from "./schema";

interface Line {
  attrs: Attributes;
  embed?: [kind: string, value: unknown];
  inline: Op[];
}

const MARK_TAGS: [name: string, tag: string][] = [
  ["link", "a"],
  ["bold", "strong"],
  ["italic", "em"],
  ["strike", "s"],
  ["underline", "u"],
  ["code", "code"],
  ["client_highlight", "mark"],
];

function toLines(ops: readonly Op[]): Line[] {
  const lines: Line[] = [];
  let inline = new OpList();
  for (const op of ops) {
    if (typeof op.insert !== "string") {
      const [kind = "", value] = Object.entries(op.insert)[0] ?? [];
      if (BLOCK_EMBEDS.includes(kind)) {
        if (inline.ops.length) lines.push({ attrs: {}, inline: inline.ops });
        inline = new OpList();
        lines.push({ attrs: {}, embed: [kind, value], inline: [] });
      } else inline.insert(op.insert, op.attributes);
      continue;
    }
    op.insert.split(NEWLINE_SPLIT_RE).forEach((part) => {
      if (part === "\n") {
        lines.push({ attrs: op.attributes ?? {}, inline: inline.ops });
        inline = new OpList();
      } else if (part) inline.insert(part, op.attributes);
    });
  }
  if (inline.ops.length) lines.push({ attrs: {}, inline: inline.ops });
  return lines;
}

function wrap(op: Op, name: string, tag: string): HTMLElement {
  const el = document.createElement(tag);
  if (name === "link" && typeof op.attributes?.link === "string") {
    el.setAttribute("href", op.attributes.link);
    if (op.attributes.link_button) el.className = "link-button";
  }
  return el;
}

function leaf(op: Op): Node {
  if (typeof op.insert === "string") return document.createTextNode(op.insert);
  const [kind = "", value] = Object.entries(op.insert)[0] ?? [];
  return embedSpec(kind).render(value);
}

function renderRuns(parent: Node, ops: Op[], marks = MARK_TAGS) {
  const [mark, ...rest] = marks;
  if (!mark) {
    for (const op of ops) parent.appendChild(leaf(op));
    return;
  }
  const [name, tag] = mark;
  let start = 0;
  while (start < ops.length) {
    const first = ops[start];
    const value = first?.attributes?.[name];
    let end = start + 1;
    while (end < ops.length && ops[end]?.attributes?.[name] === value) end++;
    const group = ops.slice(start, end);
    if (first && value) {
      const el = wrap(first, name, tag);
      renderRuns(el, group, rest);
      parent.appendChild(el);
    } else renderRuns(parent, group, rest);
    start = end;
  }
}

function inlineHtml(el: HTMLElement, line: Line) {
  renderRuns(el, line.inline);
  if (!el.firstChild) el.appendChild(document.createElement("br"));
}

function listTag(attrs: Attributes) {
  return attrs.list === "ordered" ? "ol" : "ul";
}

function appendList(root: Element, lines: Line[]) {
  const stack: HTMLElement[] = [];
  for (const line of lines) {
    const depth = Number(line.attrs.indent ?? 0);
    const tag = listTag(line.attrs);
    stack.length = Math.min(stack.length, depth + 1);
    if (stack[depth]?.localName !== tag) stack.length = Math.min(stack.length, depth);
    while (stack.length <= depth) {
      const outer = stack.at(-1);
      const parent = outer
        ? (outer.lastElementChild ?? outer.appendChild(document.createElement("li")))
        : root;
      const list = parent.appendChild(document.createElement(tag));
      const offset = Number(line.attrs.listOffset ?? 0);
      if (tag === "ol" && offset > 0 && stack.length === depth) {
        list.setAttribute("start", String(offset + 1));
      }
      stack.push(list);
    }
    const item = document.createElement("li");
    if (line.attrs.list === "checked" || line.attrs.list === "unchecked") {
      item.dataset.list = String(line.attrs.list);
    }
    inlineHtml(item, line);
    stack[depth]?.appendChild(item);
  }
}

function groupKey(line: Line): string {
  if (line.embed) return "embed";
  if (line.attrs["code-block"]) return "code";
  if (line.attrs.list) return line.attrs.blockquote ? "quoted-list" : "list";
  return line.attrs.blockquote ? "quote" : "plain";
}

function appendGroup(root: Element, key: string, lines: Line[]) {
  if (key === "code") {
    const pre = document.createElement("pre");
    pre.textContent = lines
      .map((line) => line.inline.map((op) => leafText(op)).join(""))
      .join("\n");
    root.appendChild(pre);
  } else if (key === "list" || key === "quoted-list") {
    appendList(
      key === "list" ? root : root.appendChild(document.createElement("blockquote")),
      lines,
    );
  } else if (key === "quote") {
    const quote = root.appendChild(document.createElement("blockquote"));
    for (const line of lines) inlineHtml(quote.appendChild(document.createElement("p")), line);
  } else {
    for (const line of lines) appendPlain(root, line);
  }
}

function leafText(op: Op): string {
  return leaf(op).textContent ?? "";
}

function appendPlain(root: Element, line: Line) {
  if (line.embed) {
    root.appendChild(embedSpec(line.embed[0]).render(line.embed[1]));
    return;
  }
  const header = Number(line.attrs.header ?? 0);
  inlineHtml(root.appendChild(document.createElement(header ? `h${header}` : "p")), line);
}

export function semanticHtml(ops: readonly Op[]): string {
  const root = document.createElement("div");
  let group: Line[] = [];
  let key = "";
  const close = () => {
    if (group.length) appendGroup(root, key, group);
    group = [];
  };
  for (const line of toLines(ops)) {
    const next = groupKey(line);
    if (next !== key || next === "embed" || next === "plain") close();
    key = next;
    group.push(line);
  }
  close();
  return root.innerHTML;
}

export function copyPayload(ops: readonly Op[]): { html: string; text: string } {
  const html = semanticHtml(ops);
  const { body } = new DOMParser().parseFromString(html, "text/html");
  return { html, text: domToMarkdown(body) };
}
