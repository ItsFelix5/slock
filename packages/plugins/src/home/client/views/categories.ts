import type { ChannelPlacement } from "@slock/plugins/channels/client/api/sectionMutations";
import type { Channel, ChannelId, SectionSort } from "@slock/types";
import { effectiveSort, sortRows } from "./lib/sortRows";

export type DmKind = "people" | "apps";

export interface Category {
  channels: Channel[];
  custom: boolean;
  dm?: DmKind;
  dmIds: ChannelId[];
  id: string;
  name: string;
  placement?: ChannelPlacement;
  reorderable: boolean;
  sidebar: "hid" | "active" | "all";
  sort: SectionSort;
}

function sectionShowsAllChannels(sidebar: Category["sidebar"], unreadsOnly: boolean): boolean {
  if (unreadsOnly) return false;
  return sidebar === "all";
}

export type SectionData = {
  id: string;
  name: string;
  channelIds: ChannelId[];
  sidebar: "hid" | "active" | "all";
  sort?: SectionSort;
  type: string;
};

type CategoryInput = {
  allChannels: Channel[];
  allDmIds: ChannelId[];
  hasDms: (kind: DmKind) => boolean;
  hideMuted: () => boolean;
  isChannelMuted: (id: ChannelId) => boolean;
  isChannelOpen: (id: ChannelId) => boolean;
  isChannelPinged: (id: ChannelId) => boolean;
  isChannelStarred: (id: ChannelId) => boolean;
  isChannelUnread: (id: ChannelId) => boolean;
  sections: () => SectionData[] | undefined;
  unreadsOnly: () => boolean;
};

export function buildCategories({
  allChannels,
  allDmIds,
  hasDms,
  hideMuted,
  isChannelMuted,
  isChannelOpen,
  isChannelPinged,
  isChannelStarred,
  isChannelUnread,
  sections,
  unreadsOnly,
}: CategoryInput): Category[] {
  const matchesId = (id: ChannelId, sidebar: Category["sidebar"]) => {
    if (isChannelOpen(id)) return true;
    const showsAll = sectionShowsAllChannels(sidebar, unreadsOnly());
    if (isChannelPinged(id)) return true;
    if (isChannelMuted(id)) return showsAll && !hideMuted();
    return showsAll || isChannelUnread(id);
  };
  const matches = (c: Channel, sidebar: Category["sidebar"]) => matchesId(c.id, sidebar);
  const dmIdSet = new Set(allDmIds);
  const byId = new Map(allChannels.map((c) => [c.id, c]));
  const starredIds = allChannels.filter((c) => isChannelStarred(c.id)).map((c) => c.id);
  const starredDmIds = allDmIds.filter(isChannelStarred);
  const secs = sections() ?? [];
  const channelSecs = secs.filter((s) => s.type === "standard" || s.type === "usergroup");
  const usedForRest = new Set<ChannelId>(starredIds);
  for (const s of channelSecs) for (const id of s.channelIds) usedForRest.add(id);
  const restChannels = allChannels.filter((c) => !usedForRest.has(c.id));
  const claimed = new Set<ChannelId>([...starredIds, ...starredDmIds]);
  const sortChannels = (list: Channel[], s: Pick<SectionData, "sort" | "type">) =>
    sortRows(list, effectiveSort(s.type, s.sort), {
      activity: (c) => c.lastActivity,
      name: (c) => c.name,
    });
  const sectionChannelsById = new Map<string, Channel[]>();
  const sectionDmIdsById = new Map<string, ChannelId[]>();
  for (const s of channelSecs) {
    const ids = s.channelIds.filter((id) => !claimed.has(id));
    for (const id of ids) claimed.add(id);
    const channels = ids.map((id) => byId.get(id)).filter((c): c is Channel => !!c);
    sectionChannelsById.set(s.id, sortChannels(channels, s));
    sectionDmIdsById.set(
      s.id,
      ids.filter((id) => dmIdSet.has(id)),
    );
  }
  const result: Category[] = [];
  const pushStarred = (
    id: string,
    reorderable: boolean,
    sidebar: Category["sidebar"] = "all",
    sort?: SectionSort,
  ) => {
    if (starredIds.length + starredDmIds.length === 0) return;
    const list = sortChannels(
      starredIds
        .map((cid) => byId.get(cid))
        .filter((c): c is Channel => !!c && matches(c, sidebar)),
      { sort, type: "stars" },
    );
    const dmIds = starredDmIds.filter((id) => matchesId(id, sidebar));
    if (list.length + dmIds.length > 0 || !unreadsOnly())
      result.push({
        channels: list,
        custom: false,
        dmIds,
        id,
        name: "Starred",
        placement: { kind: "stars" },
        reorderable,
        sidebar,
        sort: effectiveSort("stars", sort),
      });
  };
  const pushChannels = (
    id: string,
    reorderable: boolean,
    sidebar: Category["sidebar"] = "hid",
    sort?: SectionSort,
  ) => {
    if (restChannels.length === 0) return;
    const list = sortChannels(
      restChannels.filter((channel) => matches(channel, sidebar)),
      { sort, type: "channels" },
    );
    if (list.length > 0 || !unreadsOnly())
      result.push({
        channels: list,
        custom: false,
        dmIds: [],
        id,
        name: "Channels",
        placement: { kind: "home" },
        reorderable,
        sidebar,
        sort: effectiveSort("channels", sort),
      });
  };
  const pushDms = (id: string, dm: DmKind, reorderable: boolean, sort?: SectionSort) => {
    if (!hasDms(dm)) return;
    result.push({
      channels: [],
      custom: false,
      dm,
      dmIds: [],
      id,
      name: dm === "people" ? "Direct messages" : "Apps",
      placement: { kind: "home" },
      reorderable,
      sidebar: "all",
      sort: effectiveSort(dm === "people" ? "direct_messages" : "recent_apps", sort),
    });
  };
  const appendMissing = () => {
    if (!secs.some((s) => s.type === "stars")) pushStarred("__starred", false);
    if (!secs.some((s) => s.type === "channels")) pushChannels("channels", false);
    if (!secs.some((s) => s.type === "direct_messages")) pushDms("__dms", "people", false);
    if (!secs.some((s) => s.type === "recent_apps")) pushDms("__apps", "apps", false);
    return result;
  };
  if (secs.length === 0) return appendMissing();
  for (const s of secs) {
    if (s.type === "stars") {
      pushStarred(s.id, true, s.sidebar, s.sort);
    } else if (s.type === "channels") {
      pushChannels(s.id, true, s.sidebar, s.sort);
    } else if (s.type === "direct_messages") {
      pushDms(s.id, "people", true, s.sort);
    } else if (s.type === "recent_apps") {
      pushDms(s.id, "apps", true, s.sort);
    } else if (s.type === "standard" || s.type === "usergroup") {
      const sectionChannels = sectionChannelsById.get(s.id) ?? [];
      if (s.type === "usergroup" && sectionChannels.length === 0) continue;
      const list = sectionChannels.filter((channel) => matches(channel, s.sidebar));
      const dmIds = (sectionDmIdsById.get(s.id) ?? []).filter((id) => matchesId(id, s.sidebar));
      if (list.length + dmIds.length > 0 || !unreadsOnly())
        result.push({
          channels: list,
          custom: s.type === "standard",
          dmIds,
          id: s.id,
          name: s.name,
          placement: s.type === "standard" ? { id: s.id, kind: "section" } : undefined,
          reorderable: true,
          sidebar: s.sidebar,
          sort: effectiveSort(s.type, s.sort),
        });
    }
  }
  return appendMissing();
}
