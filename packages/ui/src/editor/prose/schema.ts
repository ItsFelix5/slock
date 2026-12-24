import { defined } from "@slock/core";
import { type MarkSpec, type Node, type NodeSpec, type NodeType, Schema } from "prosemirror-model";
import { safeUrl } from "../../safeUrl";
import { parseTagColor, tagColorClass, tagColorOf } from "../../tag/tagColors";
import { embedSpec } from "./embeds";

export const LIST_KINDS = ["bullet", "ordered", "checked", "unchecked"] as const;
export type ListKind = (typeof LIST_KINDS)[number];

const LINE_DEFAULTS: Record<string, string | number | boolean | null> = {
  blockquote: false,
  "code-block": false,
  container: false,
  context: false,
  header: 0,
  indent: 0,
  list: null,
  listOffset: 0,
};

const KNOWN_LINE_FORMATS = Object.keys(LINE_DEFAULTS);
export const INLINE_EMBEDS = ["mention", "emoji", "date"];
export const BLOCK_EMBEDS = ["divider", "columnBreak", "inlineImage"];

const SIMPLE_MARKS: Record<string, MarkSpec> = {
  bold: { parseDOM: [{ tag: "strong" }, { tag: "b" }], toDOM: () => ["strong", 0] },
  italic: { parseDOM: [{ tag: "em" }, { tag: "i" }], toDOM: () => ["em", 0] },
  strike: { parseDOM: [{ tag: "s" }, { tag: "del" }, { tag: "strike" }], toDOM: () => ["s", 0] },
  underline: { parseDOM: [{ tag: "u" }], toDOM: () => ["u", 0] },
  code: { parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] },
  client_highlight: { parseDOM: [{ tag: "mark" }], toDOM: () => ["mark", 0] },
};

function linkMark(buttons: boolean): MarkSpec {
  return {
    attrs: { href: {}, ...(buttons ? { link_button: { default: false } } : {}) },
    inclusive: false,
    parseDOM: [
      {
        tag: "a[href]",
        getAttrs: (dom) => {
          const href = safeUrl(dom.getAttribute("href") ?? undefined);
          return href ? { href, link_button: dom.classList.contains("link-button") } : false;
        },
      },
    ],
    toDOM: (mark) => [
      "a",
      {
        class: mark.attrs.link_button ? "link-button" : undefined,
        href: mark.attrs.href,
        rel: "noopener noreferrer",
        target: "_blank",
      },
      0,
    ],
  };
}

const TAG_MARK: MarkSpec = {
  attrs: { color: {} },
  parseDOM: [
    {
      tag: "span.bk-tag",
      getAttrs: (dom) => {
        const color = tagColorOf(dom);
        return color ? { color } : false;
      },
    },
  ],
  toDOM: (mark) => [
    "span",
    { class: `bk-tag ${tagColorClass(parseTagColor(mark.attrs.color) ?? "gray")}` },
    0,
  ],
};

function embedNode(block: boolean): NodeSpec {
  return {
    atom: true,
    attrs: { kind: {}, value: { default: true } },
    group: block ? "block" : "inline",
    inline: !block,
    selectable: true,
    toDOM: (node) => embedSpec(node.attrs.kind).render(node.attrs.value),
  };
}

function lineNode(formats: string[]): NodeSpec {
  const attrs = Object.fromEntries(
    formats.map((name) => [
      name,
      { default: LINE_DEFAULTS[name] ?? (name === "list" ? null : false) },
    ]),
  );
  return {
    attrs,
    content: "inline*",
    group: "block",
    toDOM: (node) => ["div", lineDomAttrs(node), 0],
  };
}

const DOM_ATTRS: Record<string, string> = {
  blockquote: "data-quote",
  "code-block": "data-code",
  container: "data-container",
  context: "data-context",
  header: "data-header",
  indent: "data-indent",
  list: "data-list",
};

export function lineDomAttrs(node: Node) {
  const out: Record<string, string> = { class: "line" };
  for (const [name, value] of Object.entries(node.attrs)) {
    if (!value) continue;
    if (name === "listOffset") out.style = `--list-offset: ${value}`;
    else out[DOM_ATTRS[name] ?? `data-${name}`] = String(value);
  }
  return out;
}

const EXTRA_FORMATS = new Set(["link", "link_button", "tag", ...INLINE_EMBEDS, ...BLOCK_EMBEDS]);

export interface EditorNodes {
  blockEmbed: NodeType;
  doc: NodeType;
  embed: NodeType;
  line: NodeType;
}

export interface EditorSchema {
  formats: ReadonlySet<string>;
  custom: string[];
  lineFormats: string[];
  nodes: EditorNodes;
  schema: Schema;
}

const cache = new Map<string, EditorSchema>();

export function editorSchema(formats: readonly string[]): EditorSchema {
  const key = [...new Set(formats)].sort().join(",");
  const cached = cache.get(key);
  if (cached) return cached;
  const has = (name: string) => formats.includes(name);
  const marks = Object.fromEntries([
    ...Object.entries(SIMPLE_MARKS).filter(([name]) => has(name)),
    ...(has("link") ? [["link", linkMark(has("link_button"))]] : []),
    ...(has("tag") ? [["tag", TAG_MARK]] : []),
  ]);
  const lineFormats = formats.filter(
    (name) =>
      KNOWN_LINE_FORMATS.includes(name) || !(name in SIMPLE_MARKS || EXTRA_FORMATS.has(name)),
  );
  const schema = new Schema({
    marks,
    nodes: {
      blockEmbed: embedNode(true),
      doc: { content: "(line | blockEmbed)+" },
      embed: embedNode(false),
      line: lineNode(lineFormats),
      text: { group: "inline" },
    },
  });
  const built = {
    custom: lineFormats.filter((name) => !KNOWN_LINE_FORMATS.includes(name)),
    formats: new Set(formats),
    lineFormats,
    nodes: {
      blockEmbed: defined(schema.nodes.blockEmbed),
      doc: defined(schema.nodes.doc),
      embed: defined(schema.nodes.embed),
      line: defined(schema.nodes.line),
    },
    schema,
  };
  cache.set(key, built);
  return built;
}

export function parseListKind(value: unknown): ListKind | null {
  return LIST_KINDS.find((kind) => kind === value) ?? null;
}
