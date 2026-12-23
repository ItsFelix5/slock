import { type EmojiSource, standardEmojiEntries } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import { fuzzySearch } from "@slock/ui";
import { createMemo } from "solid-js";

const prefsStore = service("prefs");

export interface EmojiEntry {
  aliases: string[];
  name: string;
  unicode?: string;
}

export interface EmojiMatch {
  entry: EmojiEntry;
  matched: string;
}

const spaced = (text: string) => text.replace(/[\s:_-]+/g, " ").trim();

function buildEntries(source: EmojiSource) {
  const names = source.names();
  const custom = names
    .filter((name) => source.url(name) && !source.aliasTarget(name))
    .map((name): EmojiEntry => ({ aliases: [], name }));
  const standard = standardEmojiEntries().map(
    (entry): EmojiEntry => ({ ...entry, aliases: [...entry.aliases] }),
  );
  const byName = new Map<string, EmojiEntry>();
  for (const entry of [...standard, ...custom])
    for (const name of [entry.name, ...entry.aliases]) byName.set(name, entry);
  for (const alias of names) {
    const target = source.aliasTarget(alias);
    const entry = target && byName.get(target);
    if (!entry) continue;
    entry.aliases.push(alias);
    byName.set(alias, entry);
  }
  return { byName, custom, standard };
}

export function createEmojiIndex(source: EmojiSource) {
  const built = createMemo(() => buildEntries(source));
  const emojiEntryByName = (name: string) => built().byName.get(name);

  const allEmojiEntries = createMemo(() => {
    const { byName, custom, standard } = built();
    return [...standard.filter((entry) => byName.get(entry.name) === entry), ...custom];
  });

  const candidates = createMemo(() =>
    allEmojiEntries().flatMap((entry) =>
      [entry.name, ...entry.aliases].map((matched) => ({
        entry,
        matched,
        text: spaced(matched),
      })),
    ),
  );

  const useScores = createMemo(() => {
    const scores = new Map<EmojiEntry, number>();
    for (const name of prefsStore.usedEmojiNames()) {
      const entry = emojiEntryByName(name);
      const score = prefsStore.emojiUseScore(name);
      if (entry && score > 0) scores.set(entry, (scores.get(entry) ?? 0) + score);
    }
    return scores;
  });

  function searchEmoji(query: string): EmojiMatch[] {
    const ranked = fuzzySearch(candidates(), {
      frequency: ({ entry }) => useScores().get(entry) ?? 0,
      query: spaced(query),
      text: ({ text }) => text,
    });
    const best = new Map<EmojiEntry, EmojiMatch>();
    for (const match of ranked) if (!best.has(match.entry)) best.set(match.entry, match);
    return [...best.values()];
  }

  const frequentEmoji = () =>
    [...useScores()].sort(([, a], [, b]) => b - a).map(([entry]) => entry);

  return { allEmojiEntries, emojiEntryByName, frequentEmoji, searchEmoji, source };
}

declare module "@slock/core/types" {
  interface Services {
    emoji: ReturnType<typeof createEmojiIndex>;
  }
}
