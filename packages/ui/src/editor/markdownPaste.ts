import { Delta } from "quill/core";

type Attributes = Record<string, unknown>;

export interface MarkdownSupport {
  blocks: boolean;
  codeBlocks: boolean;
  headers: boolean;
}

const INLINE_RE = new RegExp(
  [
    "\\\\([\\\\`*_~\\[\\]()#>+-])",
    "`([^`\\n]+)`",
    "\\*\\*([^\\n]+?)\\*\\*",
    "__([^\\n]+?)__",
    "~~([^\\n]+?)~~",
    "\\*([^*\\s][^*\\n]*?)\\*",
    "(?<![\\p{L}\\p{N}])_([^_\\n]+?)_(?![\\p{L}\\p{N}])",
    "~([^~\\n]+)~",
    "\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)",
  ].join("|"),
  "gu",
);

const FENCE_RE = /^```[\w-]*\s*$/;
const HEADER_RE = /^(#{1,6})\s+(.+)$/;
const QUOTE_RE = /^>\s?/;
const BULLET_RE = /^(\s*)[-*+]\s+(.*)$/;
const ORDERED_RE = /^(\s*)\d+[.)]\s+(.*)$/;
const TAB_WIDTH = 4;
const LINE_BREAK_RE = /\r\n?/g;
const TRAILING_BREAKS_RE = /\n+$/;

function inlineOps(delta: Delta, text: string, attributes: Attributes) {
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_RE)) {
    const index = match.index ?? 0;
    if (index > lastIndex) delta.insert(text.slice(lastIndex, index), attributes);
    const [whole, escaped, code, bold, boldUnderscore, strike, boldSingle, italic, strikeSingle] =
      match;
    const wrappers: [string | undefined, string][] = [
      [bold ?? boldUnderscore ?? boldSingle, "bold"],
      [italic, "italic"],
      [strike ?? strikeSingle, "strike"],
    ];
    const wrapped = wrappers.find(([inner]) => inner !== undefined);
    if (escaped !== undefined) delta.insert(escaped, attributes);
    else if (code !== undefined) delta.insert(code, { ...attributes, code: true });
    else if (wrapped) inlineOps(delta, wrapped[0] ?? "", { ...attributes, [wrapped[1]]: true });
    else inlineOps(delta, match[9] ?? "", { ...attributes, link: match[10] });
    lastIndex = index + whole.length;
  }
  if (lastIndex < text.length) delta.insert(text.slice(lastIndex), attributes);
}

function indentWidth(space: string) {
  return space.replaceAll("\t", " ".repeat(TAB_WIDTH)).length;
}

export function markdownToDelta(text: string, support: MarkdownSupport): Delta {
  const delta = new Delta();
  const lines = text.replace(LINE_BREAK_RE, "\n").replace(TRAILING_BREAKS_RE, "").split("\n");
  const widths: number[] = [];
  let inFence = false;
  const line = (content: string, attributes?: Attributes) => {
    inlineOps(delta, content, {});
    delta.insert("\n", attributes);
  };

  for (const raw of lines) {
    if (support.codeBlocks && FENCE_RE.test(raw)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      delta.insert(raw).insert("\n", { "code-block": true });
      continue;
    }
    const list = support.blocks ? (BULLET_RE.exec(raw) ?? ORDERED_RE.exec(raw)) : null;
    if (list) {
      const width = indentWidth(list[1] ?? "");
      while (widths.length && (widths.at(-1) ?? 0) > width) widths.pop();
      if (widths.at(-1) !== width) widths.push(width);
      const indent = widths.length - 1;
      line(list[2] ?? "", {
        list: BULLET_RE.test(raw) ? "bullet" : "ordered",
        ...(indent ? { indent } : {}),
      });
      continue;
    }
    widths.length = 0;
    const header = support.headers ? HEADER_RE.exec(raw) : null;
    if (header) line(header[2] ?? "", { header: header[1]?.length });
    else if (support.blocks && QUOTE_RE.test(raw))
      line(raw.replace(QUOTE_RE, ""), { blockquote: true });
    else line(raw);
  }
  return delta;
}

const MARKDOWN_SIGNS_RE =
  /^\s*(?:[-*+]\s|\d+[.)]\s|#{1,6}\s|>\s?|```)|\*\*[^\n]+\*\*|__[^\n]+__|~~[^\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\(https?:/m;

export function looksLikeMarkdown(text: string) {
  return MARKDOWN_SIGNS_RE.test(text);
}
