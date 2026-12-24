import { service } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import { createLocalPref } from "@slock/plugins/slack/client/api/localPref";
import type { Overlay } from "@slock/resource";
import type { ChannelNotify, UserId, UserPrefs } from "@slock/types";
import { createMemo, createSignal } from "solid-js";
import {
  type CustomGroup,
  parseCustomGroups,
  type Sample,
  type WordOptions,
} from "../protocol/groups";
import { allows, type Level, type Surface } from "../protocol/levels";
import { BUILT_IN_GROUPS } from "../protocol/policy";
import { createEvaluator, type Rules } from "../protocol/rules";
import { groupsFromRules } from "./legacy";
import { createVipActions } from "./vip";

const env = service("env");

type Deps = {
  channels: Services["channels"];
  overlayUserPrefs: (change: (current: UserPrefs) => UserPrefs) => Overlay;
  prefs: Services["prefs"];
  userPrefs: () => UserPrefs | undefined;
};

export function createNotificationGroups(deps: Deps) {
  const [custom, setCustom] = createLocalPref<CustomGroup[]>(
    "notification-groups",
    [],
    parseCustomGroups,
  );
  const [wordOptions, setWordOptions] = createLocalPref<Record<string, WordOptions>>(
    "pingword-options",
    {},
  );
  const [legacy, setLegacy] = createLocalPref<unknown[]>("notification-rules", []);
  if (legacy().length) {
    setCustom([...custom(), ...groupsFromRules(legacy())]);
    setLegacy([]);
  }
  const [overrides, setOverrides] = createSignal<{
    levels: Record<string, Level>;
    until?: number;
  }>({ levels: {} });
  const vips = createMemo(() => new Set<string>(deps.userPrefs()?.vipUserIds));
  const sectionOf = createMemo(() => {
    const map = new Map<string, string[]>();
    for (const section of deps.channels.sections() ?? [])
      for (const id of section.channelIds) map.set(id, [...(map.get(id) ?? []), section.id]);
    return map;
  });
  const pingwords = createMemo(() =>
    deps.prefs.highlightWords().map((word) => ({ word, ...wordOptions()[word.toLowerCase()] })),
  );

  const channelsWhere = (test: (notify: ChannelNotify) => boolean) =>
    Object.entries(deps.userPrefs()?.channelNotifications ?? {}).flatMap(([id, notify]) =>
      notify && test(notify) ? [id] : [],
    );
  const rules = createMemo(
    (): Rules => ({
      custom: custom(),
      dndUntil: deps.prefs.dndSnoozedUntil() ?? undefined,
      muted: channelsWhere((notify) => !!notify.muted),
      notifyAll: channelsWhere((notify) => notify.desktop === "everything"),
      overrides: overrides().levels,
      overridesUntil: overrides().until,
      pingwords: pingwords(),
      sections: Object.fromEntries(sectionOf()),
      vipOverridesDnd: !!deps.userPrefs()?.vipOverridesDnd,
      vips: [...vips()],
    }),
  );
  const evaluate = createMemo(() => createEvaluator(rules()));

  const levelFor = (sample: Sample): Level => evaluate()(sample, env.now());

  function addPingword(word: string, options: WordOptions): Promise<boolean> {
    const trimmed = word.trim();
    setWordOptions({ ...wordOptions(), [trimmed.toLowerCase()]: options });
    return deps.prefs
      .highlightWords()
      .some((other) => other.toLowerCase() === trimmed.toLowerCase())
      ? Promise.resolve(true)
      : deps.prefs.addHighlightWord(trimmed);
  }

  function removePingword(word: string): Promise<boolean> {
    const key = word.toLowerCase();
    setWordOptions(Object.fromEntries(Object.entries(wordOptions()).filter(([k]) => k !== key)));
    return deps.prefs.removeHighlightWord(word);
  }

  return {
    ...createVipActions(deps),
    addPingword,
    allows: (surface: Surface, sample: Sample) => allows(levelFor(sample), surface),
    customGroups: custom,
    groupList: () => [...BUILT_IN_GROUPS, ...custom().map(({ id, name }) => ({ id, name }))],
    isVip: (userId: UserId) => vips().has(userId),
    levelFor,
    pingwords,
    removeGroup: (id: string) => setCustom(custom().filter((group) => group.id !== id)),
    removePingword,
    rules,
    saveGroup: (group: CustomGroup) =>
      setCustom(
        custom().some((other) => other.id === group.id)
          ? custom().map((other) => (other.id === group.id ? group : other))
          : [...custom(), group],
      ),
    overrideLevels: (levels: Record<string, Level>, until?: number) => {
      setOverrides({ levels, until });
    },
    vipOverridesDnd: () => !!deps.userPrefs()?.vipOverridesDnd,
    vipUserIds: () => deps.userPrefs()?.vipUserIds ?? [],
  };
}
