import { isRecord } from "@slock/core";
import { isChannelId } from "@slock/slack";
import type { ChannelId } from "@slock/types";
import { isNotificationKind } from "../classify";

export const FIELDS = ["text", "channel", "sender", "kind"] as const;
export const ACTIONS = ["notify", "silence", "hide", "mute"] as const;

export type Field = (typeof FIELDS)[number];
export type Action = (typeof ACTIONS)[number];

export type Condition = {
  field: Field;
  matchCase?: boolean;
  not?: boolean;
  value: string;
  wholeWord?: boolean;
};

export type Rule = { id: string; action: Action; when: Condition[] };

export type WordOptions = { matchCase?: boolean; wholeWord?: boolean };

export type SlackShape =
  | { kind: "word"; options: WordOptions; word: string }
  | { channelId: ChannelId; kind: "all" | "muted" };

const isField = (value: unknown): value is Field => FIELDS.some((field) => field === value);
const isAction = (value: unknown): value is Action => ACTIONS.some((action) => action === value);

function isCondition(value: unknown): value is Condition {
  return (
    isRecord(value) &&
    isField(value.field) &&
    typeof value.value === "string" &&
    (value.field !== "kind" || isNotificationKind(value.value))
  );
}

const isWordOptions = (value: unknown): value is WordOptions => isRecord(value);

export function parseWordOptions(value: unknown): Record<string, WordOptions> | undefined {
  if (!isRecord(value)) return;
  const options: Record<string, WordOptions> = {};
  for (const [word, entry] of Object.entries(value))
    if (isWordOptions(entry)) options[word] = entry;
  return options;
}

export function isRule(value: unknown): value is Rule {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    isAction(value.action) &&
    Array.isArray(value.when) &&
    value.when.every(isCondition)
  );
}

export function slackShape(rule: Pick<Rule, "action" | "when">): SlackShape | undefined {
  const [only, ...rest] = rule.when;
  const value = only?.value.trim();
  if (!(only && value) || rest.length || only.not) return;
  if (only.field === "text" && rule.action === "notify")
    return {
      kind: "word",
      options: { matchCase: only.matchCase, wholeWord: only.wholeWord },
      word: value,
    };
  if (only.field !== "channel" || !isChannelId(value)) return;
  if (rule.action === "notify") return { channelId: value, kind: "all" };
  return rule.action === "mute" ? { channelId: value, kind: "muted" } : undefined;
}

export function availableActions(when: Condition[]): Action[] {
  return ACTIONS.filter(
    (action) => action === "silence" || action === "hide" || slackShape({ action, when }),
  );
}

export function isComplete(rule: Rule): boolean {
  return (
    rule.when.length > 0 &&
    rule.when.every((c) => c.value.trim()) &&
    availableActions(rule.when).includes(rule.action)
  );
}

export function slackRuleId(shape: SlackShape): string {
  return shape.kind === "word"
    ? `word:${shape.word.toLowerCase()}`
    : `${shape.kind}:${shape.channelId}`;
}
