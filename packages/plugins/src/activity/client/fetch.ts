import { defineQuery } from "@slock/plugins/query/client/api";
import { fetchCounts } from "@slock/plugins/slack/client/api";
import { broadcastRangeOf, replyError } from "@slock/slack";
import { apiGet, apiPost } from "@slock/slack/client";
import type {
  ActivityFeedPage,
  ActivityItem,
  FeedEntry,
  Message,
  RawActivityFeedEntry,
  Ts,
} from "@slock/types";
import { ACTIVITY_FEED_TYPES_PARAM } from "../protocol/feedTypes";
import { mapFeedEntry } from "./feedEntry";
import { NO_USER } from "./kinds";

export { ACTIVITY_KIND_FEED_TYPES } from "./feedEntry";

export async function fetchActivityBadgeCounts(): Promise<Record<string, number>> {
  return (await fetchCounts()).notifications ?? {};
}

export async function markActivityRead(type: string, feedTs: Ts, key: string): Promise<void> {
  const data = await apiPost("/api/activity/read", { feedTs, key, type });
  if (!data.ok) throw replyError(data, "activity.markRead failed");
}

export async function archiveActivityItem(
  type: string,
  key: string,
  ts: Ts,
  linkedItemId?: string,
): Promise<void> {
  const data = await apiPost("/api/activity/archive", { key, linkedItemId, ts, type });
  if (!data.ok) throw replyError(data, "activity.archive failed");
}

export function parseFeedEntry(raw: RawActivityFeedEntry): FeedEntry | undefined {
  return mapFeedEntry(raw, parseFloat(raw.feed_ts ?? "") * 1000);
}

const feedPages = defineQuery<string, ActivityFeedPage>({
  load: (query, { signal }) => fetchFeedPage(query, signal),
  name: "activityFeed",
  revalidates: false,
});

export function fetchActivityFeedEntries(
  limit = 50,
  cursor?: string,
  types: string = ACTIVITY_FEED_TYPES_PARAM,
  unreadOnly = false,
): Promise<ActivityFeedPage> {
  const query = new URLSearchParams({ limit: String(limit), types });
  if (cursor) query.set("cursor", cursor);
  if (unreadOnly) query.set("unreadOnly", "true");
  return feedPages.refresh(query.toString());
}

async function fetchFeedPage(query: string, signal: AbortSignal): Promise<ActivityFeedPage> {
  const data = await apiGet<{
    items?: RawActivityFeedEntry[];
    response_metadata?: { next_cursor?: string };
  }>(`/api/activity?${query}`, signal);
  if (!data.ok) throw replyError(data, "activity.feed failed");
  const entries = (data.items ?? [])
    .map(parseFeedEntry)
    .filter((entry): entry is FeedEntry => !!entry);
  return {
    entries,
    nextCursor: data.response_metadata?.next_cursor || undefined,
  };
}

export function resolveActivityEntry(
  entry: FeedEntry,
  batchedMessages?: Map<string, Message>,
): ActivityItem {
  const msg = batchedMessages?.get(`${entry.channelId}:${entry.ts}`);
  const isReaction = entry.kind === "reaction";
  const broadcastRange = entry.broadcastRange ?? (msg && broadcastRangeOf(msg));

  const userId = isReaction
    ? ((entry.userId === NO_USER ? msg?.userId : entry.userId) ?? NO_USER)
    : (msg?.userId ?? entry.userId);
  return {
    ...entry,
    attachments: msg?.attachments,
    broadcastRange,
    blocks: msg?.blocks ?? entry.blocks,
    botIcon: !isReaction && msg ? msg.botIcon : entry.botIcon,
    botId: !isReaction && msg ? msg.botId : entry.botId,
    botName: !isReaction && msg ? msg.botName : entry.botName,
    botTeamId: !isReaction && msg ? msg.botTeamId : entry.botTeamId,
    files: msg?.files ?? entry.files,
    kind: entry.kind === "channel_all" && broadcastRange ? "channel_mention" : entry.kind,
    text: msg?.text || entry.text || "",

    threadTs:
      entry.threadTs ??
      msg?.threadTs ??
      (isReaction && (msg?.replyCount ?? 0) > 0 ? msg?.ts : undefined),
    userId,
  };
}
