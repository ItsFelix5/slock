import { type Attributes, type Op, OpList } from "./opList";

const SKIPPED = new Set([
  "SCRIPT",
  "STYLE",
  "SVG",
  "HEAD",
  "TITLE",
  "META",
  "LINK",
  "IMG",
  "BUTTON",
]);
const BLOCKS = new Set([
  "ADDRESS",
  "ARTICLE",
  "ASIDE",
  "DIV",
  "FIGURE",
  "FOOTER",
  "HEADER",
  "MAIN",
  "NAV",
  "P",
  "SECTION",
  "TABLE",
  "TBODY",
  "THEAD",
  "TR",
]);
const HEADING_RE = /^H([1-6])$/;
const BOLD_TAG_RE = /^(B|STRONG)$/;
const STRIKE_TAG_RE = /^(S|DEL|STRIKE)$/;
const TRAILING_NEWLINE_RE = /\n$/;
const SPACE_RE = /[\s\u00A0]+/g;
const BOLD_WEIGHT = 600;

interface Context {
  attrs: Attributes;
  depth: number;
  marks: Attributes;
}

function styleMarks(el: HTMLElement): Attributes {
  const marks: Attributes = {};
  const weight = el.style.fontWeight;
  const bold = weight === "bold" || Number(weight) >= BOLD_WEIGHT;
  const plain = weight === "normal" || (weight !== "" && !bold);
  if (bold || (!plain && BOLD_TAG_RE.test(el.tagName))) marks.bold = true;
  if (el.tagName === "I" || el.tagName === "EM" || el.style.fontStyle === "italic")
    marks.italic = true;
  if (STRIKE_TAG_RE.test(el.tagName) || el.style.textDecoration.includes("line-through"))
    marks.strike = true;
  if (el.tagName === "U") marks.underline = true;
  if (el.tagName === "CODE") marks.code = true;
  if (el.tagName === "MARK") marks.client_highlight = true;
  const href = el.tagName === "A" ? el.getAttribute("href") : null;
  if (href) {
    marks.link = href;
    if (el.classList.contains("link-button")) marks.link_button = true;
  }
  return marks;
}

class HtmlOps {
  private readonly out = new OpList();
  private line = new OpList();

  private readonly keepHeaders: boolean;

  constructor(keepHeaders: boolean) {
    this.keepHeaders = keepHeaders;
  }

  text(value: string, marks: Attributes, verbatim = false) {
    const text = verbatim ? value : value.replace(SPACE_RE, " ");
    const leading = !verbatim && this.line.ops.length === 0;
    const trimmed = leading ? text.trimStart() : text;
    if (trimmed) this.line.insert(trimmed, marks);
  }

  flush(attrs: Attributes, force = false) {
    const { ops } = this.line;
    this.line = new OpList();
    const [first] = ops;
    if (typeof first?.insert === "string") first.insert = first.insert.trimStart();
    const last = ops.at(-1);
    if (typeof last?.insert === "string") last.insert = last.insert.trimEnd();
    const content = ops.filter((op) => op.insert !== "");
    if (!(content.length || force)) return;
    for (const op of content) this.out.insert(op.insert, op.attributes);
    this.out.insert("\n", attrs);
  }

  insertBlock(embed: Record<string, unknown>) {
    this.out.insert(embed);
  }

  verbatimLines(text: string, attrs: Attributes) {
    for (const line of text.replace(TRAILING_NEWLINE_RE, "").split("\n")) {
      this.out.insert(line);
      this.out.insert("\n", attrs);
    }
  }

  walk(node: Node, ctx: Context) {
    if (node.nodeType === Node.TEXT_NODE) {
      this.text(node.textContent ?? "", ctx.marks);
      return;
    }
    if (!(node instanceof HTMLElement) || SKIPPED.has(node.tagName.toUpperCase())) return;
    const { copy } = node.dataset;
    if (copy !== undefined) {
      this.text(copy, ctx.marks, true);
      return;
    }
    this.element(node, ctx);
  }

  private children(node: Node, ctx: Context) {
    for (const child of Array.from(node.childNodes)) this.walk(child, ctx);
  }

  private block(node: HTMLElement, ctx: Context, attrs: Attributes = ctx.attrs) {
    this.flush(ctx.attrs);
    this.children(node, { ...ctx, attrs });
    this.flush(attrs);
  }

  private element(node: HTMLElement, ctx: Context) {
    const tag = node.tagName.toUpperCase();
    const heading = HEADING_RE.exec(tag)?.[1];
    if (tag === "BR") this.flush(ctx.attrs, true);
    else if (tag === "HR") {
      this.flush(ctx.attrs);
      this.insertBlock({ divider: true });
    } else if (tag === "PRE") {
      this.flush(ctx.attrs);
      this.verbatimLines(node.textContent ?? "", { "code-block": true });
    } else if (tag === "BLOCKQUOTE") this.block(node, ctx, { ...ctx.attrs, blockquote: true });
    else if (tag === "UL" || tag === "OL") this.list(node, ctx, tag === "OL");
    else if (tag === "LI") this.block(node, ctx);
    else if (heading) {
      this.block(
        node,
        ctx,
        this.keepHeaders ? { ...ctx.attrs, header: Number(heading) } : ctx.attrs,
      );
    } else if (tag === "TD" || tag === "TH") {
      this.children(node, ctx);
      this.text(" ", ctx.marks);
    } else if (BLOCKS.has(tag)) this.block(node, ctx);
    else this.children(node, { ...ctx, marks: { ...ctx.marks, ...styleMarks(node) } });
  }

  private list(node: HTMLElement, ctx: Context, ordered: boolean) {
    this.flush(ctx.attrs);
    const start = ordered ? Number(node.getAttribute("start") ?? 1) : 1;
    const depth = ctx.depth + 1;
    Array.from(node.children).forEach((child, index) => {
      const offset = index === 0 && start > 1 ? { listOffset: start - 1 } : {};
      if (!(child instanceof HTMLElement)) return;
      const checked = child.dataset.list;
      const kind = checked === "checked" || checked === "unchecked" ? checked : undefined;
      const list = kind ?? (ordered ? "ordered" : "bullet");
      const { indent: _indent, list: _list, listOffset: _offset, ...rest } = ctx.attrs;
      const attrs = { ...rest, list, ...offset, ...(depth > 1 ? { indent: depth - 1 } : {}) };
      this.walk(child, { ...ctx, attrs, depth });
    });
  }

  result(): Op[] {
    this.flush({});
    const { ops } = this.out;
    const last = ops.at(-1);
    if (typeof last?.insert === "string" && last.insert.endsWith("\n") && !last.attributes) {
      last.insert = last.insert.slice(0, -1);
      if (!last.insert) ops.pop();
    }
    return ops;
  }
}

export function htmlToOps(html: string, keepHeaders: boolean): Op[] {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  const out = new HtmlOps(keepHeaders);
  out.walk(body, { attrs: {}, depth: 0, marks: {} });
  return out.result();
}
