import { defineQuery } from "@slock/plugins/query/client/api";
import { fetchChannelManagerIds, fetchChannelMembers } from "@slock/plugins/slack/client/api";
import type { Channel, ChannelId, User, UserId } from "@slock/types";
import { fetchChannel } from "../requests/channels";

const MISSING_RETRY_MS = 30_000;

export const channelLookup = defineQuery<ChannelId, Channel | null>({
  gcMs: Number.POSITIVE_INFINITY,
  load: fetchChannel,
  maxAgeMs: (channel) => (channel ? Number.POSITIVE_INFINITY : MISSING_RETRY_MS),
  name: "channelLookup",
  revalidates: false,
});

export const channelMemberSearch = defineQuery<
  { channelId: ChannelId; term: string },
  { complete: boolean; members: User[] }
>({
  load: async ({ channelId, term }, { signal }) => {
    const page = await fetchChannelMembers(channelId, "everyone", undefined, term, signal);
    return { complete: page.nextCursor === undefined, members: page.members };
  },
  maxAgeMs: 30_000,
  name: "channelMemberSearch",
});

export const channelManagers = defineQuery<ChannelId, Set<UserId>>({
  load: async (channelId, { signal }) => new Set(await fetchChannelManagerIds(channelId, signal)),
  maxAgeMs: 60_000,
  name: "channelManagers",
});
