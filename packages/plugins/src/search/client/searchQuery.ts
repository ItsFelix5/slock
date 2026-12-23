import type { ChannelId } from "@slock/types";

const DATE_MODIFIERS = ["during", "on", "after", "before"] as const;
const MESSAGE_ONLY = ["with", "has", "hasmy", "is"] as const;
const FILE_ONLY = ["type", "creator"] as const;

export const MESSAGE_FILTERS = ["from", "in", ...MESSAGE_ONLY, ...DATE_MODIFIERS] as const;
export const FILE_FILTERS = ["from", "in", ...FILE_ONLY, ...DATE_MODIFIERS] as const;
export const MODIFIERS = [...MESSAGE_FILTERS, ...FILE_ONLY] as const;
export type Modifier = (typeof MODIFIERS)[number];

export const PEOPLE_MODIFIERS: ReadonlySet<string> = new Set(["creator", "from", "with"]);

export const SWITCHER_SCOPES = ["all", "people", "channels", "files", "canvases", "lists"] as const;
export type Scope = (typeof SWITCHER_SCOPES)[number] | "messages";

export const SCOPE_PREFIXES: Partial<Record<Scope, string>> = {
  channels: "#",
  files: "§",
  people: "@",
};

const FILE_SCOPES: ReadonlySet<Scope> = new Set(["files", "canvases", "lists"]);
export const isFileScope = (scope: Scope) => FILE_SCOPES.has(scope);

export const SORT_MODES = ["relevant", "newest", "oldest"] as const;
export type SortMode = (typeof SORT_MODES)[number];

export interface SearchInputs {
  excludeBots: boolean;
  myChannels: boolean;
  query: string;
  scope: Scope;
  sort: SortMode;
}

export interface SearchRequest extends SearchInputs {
  jumpOnly: boolean;
  term: string;
}

export const DEFAULT_INPUTS: SearchInputs = {
  excludeBots: false,
  myChannels: false,
  query: "",
  scope: "all",
  sort: "relevant",
};

export const MESSAGE_INPUTS: SearchInputs = { ...DEFAULT_INPUTS, scope: "messages" };

export interface QueryToken {
  end: number;
  modifier: Modifier;
  negated: boolean;
  start: number;
  value: string;
}

const MODIFIER_GROUP = `(${MODIFIERS.join("|")})`;
const UNFINISHED_TOKEN = new RegExp(`(?<=^|\\s)-?${MODIFIER_GROUP}:[@#]?(?=\\s|$)`, "gi");

const tokenPattern = () => new RegExp(`(?<=^|\\s)(-)?${MODIFIER_GROUP}:(<[^>]*>|\\S+)`, "gi");

export function parseTokens(query: string): QueryToken[] {
  return [...query.matchAll(tokenPattern())].flatMap((match) => {
    const [whole, negation, name = "", value = ""] = match;
    const modifier = MODIFIERS.find((known) => known === name.toLowerCase());
    if (!modifier) return [];
    const start = match.index;
    return [{ end: start + whole.length, modifier, negated: !!negation, start, value }];
  });
}

function collapseSpaces(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function rewriteTokens(query: string, rewrite: (token: QueryToken) => string): string {
  let result = "";
  let copied = 0;
  for (const token of parseTokens(query)) {
    result += query.slice(copied, token.start) + rewrite(token);
    copied = token.end;
  }
  return collapseSpaces(result + query.slice(copied));
}

const writeToken = ({ modifier, negated, value }: QueryToken) =>
  `${negated ? "-" : ""}${modifier}:${value}`;

export const freeText = (query: string) => rewriteTokens(query, () => "");

const normalizeQuery = (query: string) => rewriteTokens(query, writeToken);

export const withoutModifier = (query: string, modifier: Modifier) =>
  rewriteTokens(query, (token) => (token.modifier === modifier ? "" : writeToken(token)));

function usesAny(query: string, modifiers: readonly Modifier[]): boolean {
  return parseTokens(query).some(({ modifier }) => modifiers.includes(modifier));
}

export const hasMessageOnlyFilter = (query: string) => usesAny(query, MESSAGE_ONLY);

const prefixedScope = (query: string) =>
  SWITCHER_SCOPES.find((scope) => SCOPE_PREFIXES[scope] === query.charAt(0));

export function withoutPrefix(query: string): string {
  const text = query.trimStart();
  return prefixedScope(text) ? text.slice(1).trimStart() : query;
}

export function resolveRequest(inputs: SearchInputs, jumpOnly = false): SearchRequest {
  let query = normalizeQuery(inputs.query.replace(UNFINISHED_TOKEN, ""));
  const marked = inputs.scope === "messages" ? undefined : prefixedScope(query);
  if (marked) query = withoutPrefix(query);
  const fileOnly = inputs.scope === "all" && usesAny(query, FILE_ONLY);
  let scope = marked ?? (fileOnly ? "files" : inputs.scope);
  if (jumpOnly && scope !== "people" && scope !== "channels") scope = "all";
  return { ...inputs, jumpOnly, query, scope, term: freeText(query) };
}

export function buildSearchQuery(query: string, inChannelId?: ChannelId): string {
  const filter = inChannelId ? `in:<#${inChannelId}>` : "";
  return [query.trim(), filter].filter(Boolean).join(" ");
}

interface SortParams {
  sort: "score" | "timestamp";
  sortDir: "asc" | "desc";
}

const SORT_PARAMS: Record<SortMode, SortParams> = {
  newest: { sort: "timestamp", sortDir: "desc" },
  oldest: { sort: "timestamp", sortDir: "asc" },
  relevant: { sort: "score", sortDir: "desc" },
};

export const sortParams = (mode: SortMode) => SORT_PARAMS[mode];
