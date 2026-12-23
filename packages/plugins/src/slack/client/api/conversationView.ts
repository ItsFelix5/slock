import { defineQuery } from "@slock/plugins/query/client/api";
import {
  mapChannel,
  mapChannelDetails,
  mapChannelPosting,
  mapUser,
  parseFileId,
  replyError,
} from "@slock/slack";
import { apiGet } from "@slock/slack/client";
import type {
  CanvasListItem,
  ChannelId,
  ConversationViewData,
  RawChannel,
  RawUser,
} from "@slock/types";

function mapCanvasTabs(channel: RawChannel): CanvasListItem[] {
  const seen = new Set<string>();
  const result: CanvasListItem[] = [];
  const defaultCanvas = channel.properties?.canvas;
  const defaultFileId = defaultCanvas?.is_empty ? undefined : defaultCanvas?.file_id;
  if (defaultFileId) {
    seen.add(defaultFileId);
    result.push({ fileId: parseFileId(defaultFileId), title: "" });
  }
  for (const tab of channel.properties?.tabs ?? []) {
    const fileId = tab.type === "canvas" ? tab.data?.file_id : undefined;
    if (!fileId || seen.has(fileId)) continue;
    seen.add(fileId);
    result.push({ fileId: parseFileId(fileId), title: tab.label?.trim() ?? "" });
  }
  return result;
}

const FRESH_MS = 60_000;

async function loadConversationView(
  channelId: ChannelId,
  signal: AbortSignal,
): Promise<ConversationViewData> {
  const data = await apiGet<{
    channel?: RawChannel;
    users?: RawUser[];
  }>(`/api/channels/${channelId}/view`, signal);
  if (!data.ok) throw replyError(data, "conversations.view failed");

  return {
    canvases: data.channel ? mapCanvasTabs(data.channel) : [],
    channel: data.channel
      ? { ...mapChannel(data.channel), posting: mapChannelPosting(data.channel) }
      : {
          archived: false,
          id: channelId,
          name: channelId,
          private: true,
          topic: "",
          unread: false,
        },
    details: data.channel
      ? mapChannelDetails(data.channel)
      : {
          archived: false,
          created: 0,
          id: channelId,
          name: channelId,
          private: true,
          purpose: "",
          topic: "",
        },
    lastRead: parseFloat(data.channel?.last_read ?? "") * 1000 || undefined,
    users: (data.users ?? []).filter((user) => user.id).map(mapUser),
  };
}

export const conversationView = defineQuery<ChannelId, ConversationViewData>({
  load: (channelId, { signal }) => loadConversationView(channelId, signal),
  maxAgeMs: FRESH_MS,
  name: "conversationView",
});

export function fetchConversationView(channelId: ChannelId): Promise<ConversationViewData> {
  return conversationView.ensure(channelId);
}

export function invalidateConversationView(channelId: ChannelId): void {
  conversationView.invalidate(channelId);
}
