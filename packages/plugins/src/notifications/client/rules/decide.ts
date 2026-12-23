import { escapeRegExp } from "@slock/core";
import { type Condition, type Rule, slackShape, type WordOptions } from "./rule";

export type Sample = { channelId: string; kind: string; text: string; userId?: string };
export type Verdict = "show" | "silence" | "hide";

const WORD_EDGE = String.raw`[\p{L}\p{N}_]`;

export function textMatches(word: string, { matchCase, wholeWord }: WordOptions, text: string) {
  if (!word) return false;
  const body = escapeRegExp(word);
  const source = wholeWord ? `(?<!${WORD_EDGE})${body}(?!${WORD_EDGE})` : body;
  return new RegExp(source, matchCase ? "u" : "iu").test(text);
}

function holds(condition: Condition, sample: Sample) {
  const hit = {
    channel: () => sample.channelId === condition.value,
    kind: () => sample.kind === condition.value,
    sender: () => sample.userId === condition.value,
    text: () => textMatches(condition.value.trim(), condition, sample.text),
  }[condition.field]();
  return condition.not ? !hit : hit;
}

function pingwords(rules: Rule[]) {
  return rules.flatMap((rule) => {
    const shape = slackShape(rule);
    return shape?.kind === "word" ? [shape] : [];
  });
}

function stricterThanSlack(words: ReturnType<typeof pingwords>) {
  return words.some(({ options }) => options.matchCase || options.wholeWord);
}

export function decide(rules: Rule[], sample: Sample): Verdict {
  let verdict: Verdict = "show";
  for (const rule of rules) {
    if (
      (rule.action !== "hide" && rule.action !== "silence") ||
      !rule.when.every((c) => holds(c, sample))
    )
      continue;
    if (rule.action === "hide") return "hide";
    verdict = "silence";
  }
  if (sample.kind !== "keyword") return verdict;
  const words = pingwords(rules);
  const falseAlarm =
    stricterThanSlack(words) &&
    !words.some(({ options, word }) => textMatches(word, options, sample.text));
  return falseAlarm ? "hide" : verdict;
}
