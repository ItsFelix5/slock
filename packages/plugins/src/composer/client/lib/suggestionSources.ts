import { service } from "@slock/core/solid";
import { channelMatches } from "@slock/plugins/slack/client/api";
import type { ChannelId, User } from "@slock/types";
import { fuzzySearch } from "@slock/ui";
import type { Setter } from "solid-js";
import type {
  ChannelSuggestItem,
  CommandSuggestItem,
  EmojiSuggestItem,
  SpecialMentionSuggestItem,
  SuggestState,
  TemplateSuggestItem,
  UsergroupSuggestItem,
  UserSuggestItem,
} from "../api/editor/suggestTypes";
import { stripLeadingAt } from "./mentions";

const channelsStore = service("channels");
const usersStore = service("users");
const prefsStore = service("prefs");
const emojiIndex = service("emoji");

const templates = service("templates");
const slashCommands = service("slash-commands");

const usergroups = service("usergroups");

export type SuggestionOptions = {
  suggest: () => SuggestState | null;
  setSuggest: Setter<SuggestState | null>;
  applyTextSuggestion: (item: SuggestState["items"][number], state: SuggestState) => void;
  includeCommands?: boolean;
  lineCommands?: () => CommandSuggestItem[];
  includeBroadcastMentions?: boolean;

  channelId?: () => ChannelId | undefined;
};

const USER_LIMIT = 50;

const SPECIAL_MENTIONS: Omit<SpecialMentionSuggestItem, "kind">[] = [
  { description: "Notify everyone in this channel", id: "channel", name: "channel" },
  { description: "Notify online people in this channel", id: "here", name: "here" },
];

function specialMentionItems(query: string, canBroadcast: boolean): SpecialMentionSuggestItem[] {
  if (!canBroadcast) return [];
  return SPECIAL_MENTIONS.filter((m) => m.id.startsWith(query)).map(
    (m): SpecialMentionSuggestItem => ({ ...m, kind: "special" }),
  );
}

function usergroupItems(query: string): UsergroupSuggestItem[] {
  return fuzzySearch(usergroups.mentionableUsergroups(), {
    query,
    text: (g) => stripLeadingAt(g.name),
  })
    .slice(0, 8)
    .map((g) => ({ id: g.id, kind: "usergroup", name: stripLeadingAt(g.name) }));
}

function isChannelBroadcastManager(channelId: ChannelId | undefined): boolean {
  if (!channelId) return false;
  const me = usersStore.currentUser();
  if (!me) return false;
  if (me.isWorkspaceAdmin) return true;
  return channelsStore.channelManagerIds(channelId)?.has(me.id) ?? false;
}

type ChannelCandidate = { id: ChannelId; name: string; private: boolean };

export function createStaticSuggestion(
  kind: "command" | "emoji",
  start: number,
  query: string,
  lineCommands?: CommandSuggestItem[],
): SuggestState | null {
  if (kind === "command") {
    const available: CommandSuggestItem[] = slashCommands
      .available()
      .map((command) => ({ ...command, kind: "command" }));
    const ranked = fuzzySearch(lineCommands ?? available, {
      query,
      text: (c) => c.name,
    });
    const items = lineCommands ? ranked : ranked.slice(0, 8);
    return items.length > 0 ? { active: 0, items, kind, start } : null;
  }
  const ranked = query
    ? emojiIndex.searchEmoji(query)
    : emojiIndex.frequentEmoji().map((entry) => ({ entry, matched: entry.name }));
  const items: EmojiSuggestItem[] = ranked.slice(0, 50).map(({ entry, matched }) => ({
    alias: matched === entry.name ? undefined : matched,
    kind: "emoji",
    name: entry.name,
    unicode: entry.unicode,
  }));
  return items.length > 0 ? { active: 0, items, kind, start } : null;
}

export function templateSuggestion(start: number, query: string): SuggestState | null {
  const items: TemplateSuggestItem[] = fuzzySearch(templates.templates(), {
    query,
    text: (t) => t.name,
  })
    .slice(0, 8)
    .map((t) => ({ blocks: t.blocks, files: t.files, id: t.id, kind: "template", name: t.name }));
  return items.length > 0 ? { active: 0, items, kind: "template", start } : null;
}

export function updateUserSuggestions(
  opts: SuggestionOptions,
  trigger: { kind: "user" | "userlink"; start: number },
  query: string,
  requestId: number,
  currentRequestId: () => number,
) {
  const channelId = trigger.kind === "user" ? opts.channelId?.() : undefined;
  const me = usersStore.currentUser();
  const pool = new Map<string, User>(usersStore.knownUsers().map((u) => [u.id, u]));
  if (me) pool.set(me.id, me);
  const userItems = (): UserSuggestItem[] => {
    const found = channelId ? channelsStore.channelMemberMatches(channelId, query) : undefined;
    const inChannel = new Set(found?.members.map((member) => member.id));
    return fuzzySearch([...pool.values()], {
      altText: (u) => [u.realName, u.originalName].filter(Boolean).join(" "),
      frequency: (u) => prefsStore.frecencyScore(u.id),
      looseTiers: true,
      priority: (u) => Number(inChannel.has(u.id)),
      query,
      text: (u) => u.name,
    })
      .slice(0, USER_LIMIT)
      .map((u) => ({
        id: u.id,
        kind: "user",
        name: u.name,
        notInChannel: !!found?.complete && !inChannel.has(u.id),
        user: u,
        you: u.id === me?.id,
      }));
  };
  const buildState = (): SuggestState => {
    if (trigger.kind === "userlink")
      return { active: 0, items: userItems(), kind: "userlink", start: trigger.start };
    const canBroadcast =
      opts.includeBroadcastMentions !== false && isChannelBroadcastManager(channelId);
    const items = [
      ...specialMentionItems(query, canBroadcast),
      ...usergroupItems(query),
      ...userItems(),
    ];
    return { active: 0, items, kind: "user", start: trigger.start };
  };
  const refresh = () => {
    if (requestId !== currentRequestId()) return;
    opts.setSuggest((prev) => (prev?.kind === trigger.kind ? buildState() : prev));
  };
  opts.setSuggest(buildState());
  if (channelId && !channelsStore.channelMemberMatches(channelId, query))
    channelsStore.ensureChannelMemberMatches(channelId, query).then(refresh);
  if (channelId && !channelsStore.channelManagerIds(channelId))
    channelsStore.ensureChannelManagers(channelId).then(refresh);
  if (!query) return;
  usersStore
    .searchUsers(query)
    .then((found) => {
      for (const user of found) pool.set(user.id, user);
      refresh();
    })
    .catch(() => {});
}

export function updateChannelSuggestions(
  opts: SuggestionOptions,
  start: number,
  query: string,
  requestId: number,
  currentRequestId: () => number,
) {
  const toItems = (list: ChannelCandidate[]): ChannelSuggestItem[] =>
    fuzzySearch(list, {
      frequency: (c) => prefsStore.frecencyScore(c.id),
      query,
      text: (c) => c.name,
    })
      .slice(0, 8)
      .map((c) => ({
        id: c.id,
        kind: "channel",
        name: c.name,
        notInChannel: !channelsStore.isChannelMember(c.id),
        private: c.private,
      }));
  const localChannels = channelsStore.channels();
  opts.setSuggest({
    active: 0,
    items: toItems(localChannels),
    kind: "channel",
    start,
  });
  if (!query) return;
  channelMatches
    .ensure(query)
    .then((found) => {
      if (requestId !== currentRequestId()) return;
      const merged = new Map<string, ChannelCandidate>(localChannels.map((c) => [c.id, c]));
      for (const channel of found) merged.set(channel.id, channel);
      opts.setSuggest((prev) =>
        prev?.kind === "channel" ? { ...prev, items: toItems([...merged.values()]) } : prev,
      );
    })
    .catch(() => {});
}
