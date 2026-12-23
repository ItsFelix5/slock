import type { Services } from "@slock/core/types";
import { createLocalPref } from "@slock/plugins/slack/client/api/localPref";
import { createMemo } from "solid-js";
import { decide, type Sample } from "./decide";
import {
  isRule,
  parseWordOptions,
  type Rule,
  type SlackShape,
  slackRuleId,
  slackShape,
  type WordOptions,
} from "./rule";

type Deps = {
  channels: Services["channels"]["channels"];
  prefs: Services["prefs"];
};

const LOCAL_PREFIX = "local:";

function ruleFrom(shape: SlackShape): Rule {
  const id = slackRuleId(shape);
  if (shape.kind === "word")
    return { id, action: "notify", when: [{ field: "text", value: shape.word, ...shape.options }] };
  return {
    id,
    action: shape.kind === "muted" ? "mute" : "notify",
    when: [{ field: "channel", value: shape.channelId }],
  };
}

export function createRuleStore({ channels, prefs }: Deps) {
  const [local, setLocal] = createLocalPref<Rule[]>("notification-rules", [], (value) =>
    Array.isArray(value) ? value.filter(isRule) : undefined,
  );
  const [wordOptions, setWordOptions] = createLocalPref<Record<string, WordOptions>>(
    "pingword-options",
    {},
    parseWordOptions,
  );

  const rules = createMemo<Rule[]>(() => [
    ...prefs
      .highlightWords()
      .map((word) =>
        ruleFrom({ kind: "word", options: wordOptions()[word.toLowerCase()] ?? {}, word }),
      ),
    ...channels().flatMap((channel) => [
      ...(prefs.channelNotify(channel.id).muted
        ? [ruleFrom({ channelId: channel.id, kind: "muted" })]
        : []),
      ...(prefs.isChannelNotifyAll(channel.id)
        ? [ruleFrom({ channelId: channel.id, kind: "all" })]
        : []),
    ]),
    ...local(),
  ]);

  function apply(rule: Rule): Promise<boolean> {
    const shape = slackShape(rule);
    if (!shape) {
      setLocal([...local().filter((other) => other.id !== rule.id), rule]);
      return Promise.resolve(true);
    }
    if (shape.kind === "word") {
      const key = shape.word.toLowerCase();
      setWordOptions({ ...wordOptions(), [key]: shape.options });
      const known = prefs.highlightWords().some((word) => word.toLowerCase() === key);
      return known ? Promise.resolve(true) : prefs.addHighlightWord(shape.word);
    }
    return shape.kind === "muted"
      ? prefs.setChannelNotify(shape.channelId, "muted", true)
      : prefs.setChannelNotify(shape.channelId, "desktop", "everything");
  }

  function remove(rule: Rule): Promise<boolean> {
    const shape = slackShape(rule);
    if (!shape) {
      setLocal(local().filter((other) => other.id !== rule.id));
      return Promise.resolve(true);
    }
    if (shape.kind === "word") {
      const key = shape.word.toLowerCase();
      setWordOptions(Object.fromEntries(Object.entries(wordOptions()).filter(([k]) => k !== key)));
      return prefs.removeHighlightWord(shape.word);
    }
    return shape.kind === "muted"
      ? prefs.setChannelNotify(shape.channelId, "muted", false)
      : prefs.setChannelNotify(shape.channelId, "desktop", "mentions_dms");
  }

  async function save(rule: Rule, previous?: Rule): Promise<boolean> {
    const shape = slackShape(rule);
    const id = shape
      ? slackRuleId(shape)
      : rule.id.startsWith(LOCAL_PREFIX)
        ? rule.id
        : `${LOCAL_PREFIX}${crypto.randomUUID()}`;
    const next = { ...rule, id };
    if (!(await apply(next))) return false;
    return previous && previous.id !== id ? remove(previous) : true;
  }

  function isPending(rule: Rule): boolean {
    const shape = slackShape(rule);
    if (!shape) return false;
    if (shape.kind === "word") return prefs.isHighlightWordsPending();
    return prefs.isNotifyPending(shape.channelId, shape.kind === "muted" ? "muted" : "desktop");
  }

  return {
    decide: (sample: Sample) => decide(rules(), sample),
    isPending,
    ready: prefs.preferencesReady,
    remove,
    rules,
    save,
  };
}
