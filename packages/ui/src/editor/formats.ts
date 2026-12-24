export const INLINE_MARKS: [char: string, format: "bold" | "italic" | "strike" | "code"][] = [
  ["*", "bold"],
  ["_", "italic"],
  ["~", "strike"],
  ["`", "code"],
];

export const INLINE_STYLE_FORMATS = [
  ...INLINE_MARKS.map(([, format]) => format),
  "underline",
  "client_highlight",
] as const;

export type InlineFormat = (typeof INLINE_STYLE_FORMATS)[number];

export const BASE_FORMATS = [...INLINE_STYLE_FORMATS, "tag", "link", "mention", "emoji"];
export const EXTENDED_FORMATS = [
  "blockquote",
  "container",
  "columnBreak",
  "context",
  "header",
  "indent",
  "list",
  "listOffset",
  "code-block",
  "divider",
  "date",
  "inlineImage",
];

export const toggledCheck = (list: unknown) =>
  list === "checked" ? "unchecked" : list === "unchecked" ? "checked" : undefined;

export const SINGLE_LINE_FORMATS = ["container", "context", "header"];
export const EXIT_ON_BACKSPACE_FORMATS = [...SINGLE_LINE_FORMATS, "blockquote", "code-block"];

export type LinePrefixFormat = {
  prefix: RegExp;
  length: number;
  format: string;
  value: string | number | boolean;
};
