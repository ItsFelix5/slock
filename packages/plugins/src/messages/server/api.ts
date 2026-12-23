import type { HistoryReply } from "@slock/plugins/slack/server/api/slackReplies";
import { trimMessage } from "@slock/plugins/slack/server/api/trim/slackMessages";

const HISTORY_PARAM_KEYS = ["cursor", "latest", "oldest", "inclusive", "limit"] as const;

export function historyParams(
  base: Record<string, string>,
  searchParams: URLSearchParams,
): Record<string, string> {
  const params: Record<string, string> = { ...base, include_all_metadata: "true" };
  for (const key of HISTORY_PARAM_KEYS) {
    const value = searchParams.get(key);
    if (value) params[key] = value;
  }
  return params;
}

export function trimHistory(data: HistoryReply) {
  return {
    has_more: data.has_more,
    messages: data.messages?.map(trimMessage),
    pin_count: data.pin_count,
    ok: true,
    response_metadata: data.response_metadata
      ? { next_cursor: data.response_metadata.next_cursor }
      : undefined,
  };
}
