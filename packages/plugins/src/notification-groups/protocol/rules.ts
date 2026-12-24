import { isRecord } from "@slock/core";
import { type CustomGroup, type Pingword, parseCustomGroups, type Sample } from "./groups";
import { isLevel, type Level } from "./levels";
import { createLevelFor } from "./policy";

// Everything a notification level depends on, as plain data: the page decides from it, and the
// desktop app's server is sent a copy so it decides the same way with no window open. Anything
// temporary carries its end time, so an old copy cannot silence things forever.
export type Rules = {
  custom: CustomGroup[];
  dndUntil?: number;
  muted: string[];
  notifyAll: string[];
  overrides: Record<string, Level>;
  overridesUntil?: number;
  pingwords: Pingword[];
  sections: Record<string, string[]>;
  vipOverridesDnd: boolean;
  vips: string[];
};

export function createEvaluator(rules: Rules) {
  const muted = new Set(rules.muted);
  const notifyAll = new Set(rules.notifyAll);
  const vips = new Set(rules.vips);
  const levelFor = createLevelFor(rules.custom, {
    isMuted: (id) => muted.has(id),
    isNotifyAll: (id) => notifyAll.has(id),
    isVip: (id) => vips.has(id),
    pingwords: () => rules.pingwords,
    sectionsOf: (id) => rules.sections[id] ?? [],
    vipOverridesDnd: () => rules.vipOverridesDnd,
  });
  return (sample: Sample, now: number): Level => {
    const overrides = (rules.overridesUntil ?? Infinity) > now ? rules.overrides : {};
    return levelFor(sample, { dnd: (rules.dndUntil ?? 0) > now, overrides });
  };
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];

const optionalNumber = (value: unknown) => (typeof value === "number" ? value : undefined);

function record<T>(value: unknown, parse: (item: unknown) => T | undefined): Record<string, T> {
  const entries = isRecord(value) ? Object.entries(value) : [];
  return Object.fromEntries(
    entries.flatMap(([key, item]) => {
      const parsed = parse(item);
      return parsed === undefined ? [] : [[key, parsed]];
    }),
  );
}

function pingword(value: unknown): Pingword[] {
  if (!(isRecord(value) && typeof value.word === "string")) return [];
  return [{ matchCase: !!value.matchCase, wholeWord: !!value.wholeWord, word: value.word }];
}

export function parseRules(value: unknown): Rules | undefined {
  if (!isRecord(value)) return;
  return {
    custom: parseCustomGroups(value.custom) ?? [],
    dndUntil: optionalNumber(value.dndUntil),
    muted: strings(value.muted),
    notifyAll: strings(value.notifyAll),
    overrides: record(value.overrides, (level) => (isLevel(level) ? level : undefined)),
    overridesUntil: optionalNumber(value.overridesUntil),
    pingwords: Array.isArray(value.pingwords) ? value.pingwords.flatMap(pingword) : [],
    sections: record(value.sections, strings),
    vipOverridesDnd: value.vipOverridesDnd === true,
    vips: strings(value.vips),
  };
}
