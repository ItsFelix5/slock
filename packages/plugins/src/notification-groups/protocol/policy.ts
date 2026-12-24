import { type CustomGroup, type Facts, type Member, type Sample, textMatches } from "./groups";
import { type Level, loudest, quiet } from "./levels";

type Group = { id: string; level: Level; matches: (sample: Sample) => boolean };

export type State = { dnd: boolean; overrides: Record<string, Level> };

export const FALLBACK_ID = "everything-else";

function memberMatches(member: Member, sample: Sample, facts: Facts): boolean {
  switch (member.type) {
    case "user":
      return sample.userId === member.id;
    case "channel":
      return sample.channelId === member.id;
    case "section":
      return facts.sectionsOf(sample.channelId).includes(member.id);
    default:
      return textMatches(member.word.trim(), member, sample.text);
  }
}

function kindGroups(facts: Facts): Group[] {
  const ofKind =
    (...kinds: string[]) =>
    (sample: Sample) =>
      kinds.includes(sample.kind);
  const falseAlarm = (sample: Sample) => {
    const words = facts.pingwords();
    return (
      sample.kind === "keyword" &&
      words.some(({ matchCase, wholeWord }) => matchCase || wholeWord) &&
      !words.some((word) => textMatches(word.word, word, sample.text))
    );
  };
  return [
    { id: "dms", level: "notify", matches: ofKind("dm") },
    { id: "mentions", level: "notify", matches: ofKind("mention", "channel_mention") },
    { id: "threads", level: "notify", matches: ofKind("thread_reply") },
    {
      id: "all-messages",
      level: "notify",
      matches: (sample) => sample.kind === "channel_all" || facts.isNotifyAll(sample.channelId),
    },
    {
      id: "pingwords",
      level: "notify",
      matches: (sample) => sample.kind === "keyword" && !falseAlarm(sample),
    },
    { id: "false-alarm", level: "hide", matches: falseAlarm },
  ];
}

export function createLevelFor(custom: CustomGroup[], facts: Facts) {
  const people: Group[] = [
    {
      id: "vip",
      level: facts.vipOverridesDnd() ? "breakthrough" : "notify",
      matches: (sample) => !!sample.userId && facts.isVip(sample.userId),
    },
    ...custom.map((group) => ({
      id: group.id,
      level: group.level,
      matches: (sample: Sample) =>
        group.members.some((member) => memberMatches(member, sample, facts)),
    })),
  ];
  const kinds = kindGroups(facts);
  const fallback: Group = { id: FALLBACK_ID, level: "notify", matches: () => true };
  return (sample: Sample, { dnd, overrides }: State): Level => {
    const hits = [people, kinds].map((tier) => tier.filter((group) => group.matches(sample)));
    const tier = hits.find((found) => found.length) ?? [fallback];
    const levels = tier.map((group) => overrides[group.id] ?? group.level);
    return quiet(loudest(levels), dnd || facts.isMuted(sample.channelId));
  };
}

export const BUILT_IN_GROUPS = [
  { id: "vip", name: "VIPs" },
  { id: "dms", name: "Direct messages" },
  { id: "mentions", name: "Mentions" },
  { id: "threads", name: "Threads" },
  { id: "all-messages", name: "All messages channels" },
  { id: "pingwords", name: "Pingwords" },
  { id: FALLBACK_ID, name: "Everything else" },
];
