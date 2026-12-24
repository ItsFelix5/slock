import { escapeRegExp, isRecord } from "@slock/core";
import { isLevel, type Level } from "./levels";

export type WordOptions = { matchCase?: boolean; wholeWord?: boolean };

const WORD_EDGE = String.raw`[\p{L}\p{N}_]`;

export function textMatches(word: string, { matchCase, wholeWord }: WordOptions, text: string) {
  if (!word) return false;
  const body = escapeRegExp(word);
  const source = wholeWord ? `(?<!${WORD_EDGE})${body}(?!${WORD_EDGE})` : body;
  return new RegExp(source, matchCase ? "u" : "iu").test(text);
}

export type Sample = { channelId: string; kind: string; text: string; userId?: string };

export type Member =
  | { id: string; type: "user" | "channel" | "section" }
  | ({ type: "word"; word: string } & WordOptions);

export type CustomGroup = { id: string; level: Level; members: Member[]; name: string };

export type Pingword = { word: string } & WordOptions;

export type Facts = {
  isMuted: (channelId: string) => boolean;
  isNotifyAll: (channelId: string) => boolean;
  isVip: (userId: string) => boolean;
  pingwords: () => Pingword[];
  sectionsOf: (channelId: string) => string[];
  vipOverridesDnd: () => boolean;
};

function isMember(value: unknown): value is Member {
  if (!isRecord(value)) return false;
  if (value.type === "word") return typeof value.word === "string";
  return (
    (value.type === "user" || value.type === "channel" || value.type === "section") &&
    typeof value.id === "string"
  );
}

function isCustomGroup(value: unknown): value is CustomGroup {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    isLevel(value.level) &&
    Array.isArray(value.members) &&
    value.members.every(isMember)
  );
}

export function parseCustomGroups(value: unknown): CustomGroup[] | undefined {
  return Array.isArray(value) ? value.filter(isCustomGroup) : undefined;
}
