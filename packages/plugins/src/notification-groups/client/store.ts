import type { Services } from "@slock/core/types";
import { createLocalPref } from "@slock/plugins/slack/client/api/localPref";
import type { Overlay } from "@slock/resource";
import { isChannelId } from "@slock/slack";
import type { UserId, UserPrefs } from "@slock/types";
import { createMemo, createSignal } from "solid-js";
import { type CustomGroup, parseCustomGroups, type Sample, type WordOptions } from "./groups";
import { groupsFromRules } from "./legacy";
import { allows, type Level, type Surface } from "./levels";
import { BUILT_IN_GROUPS, createLevelFor } from "./policy";
import { createVipActions } from "./vip";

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
  const [overrides, setOverrides] = createSignal<Record<string, Level>>({});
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

  const levelForSample = createMemo(() =>
    createLevelFor(custom(), {
      isMuted: (id) => isChannelId(id) && deps.prefs.isChannelMuted(id),
      isNotifyAll: (id) => isChannelId(id) && deps.prefs.isChannelNotifyAll(id),
      isVip: (id) => vips().has(id),
      pingwords,
      sectionsOf: (id) => sectionOf().get(id) ?? [],
      vipOverridesDnd: () => !!deps.userPrefs()?.vipOverridesDnd,
    }),
  );

  const levelFor = (sample: Sample): Level =>
    levelForSample()(sample, { dnd: deps.prefs.isDndActive(), overrides: overrides() });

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
    saveGroup: (group: CustomGroup) =>
      setCustom(
        custom().some((other) => other.id === group.id)
          ? custom().map((other) => (other.id === group.id ? group : other))
          : [...custom(), group],
      ),
    overrideLevels: (next: Record<string, Level>) => {
      setOverrides(next);
    },
    vipOverridesDnd: () => !!deps.userPrefs()?.vipOverridesDnd,
    vipUserIds: () => deps.userPrefs()?.vipUserIds ?? [],
  };
}
