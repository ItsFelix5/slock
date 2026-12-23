import { replyError } from "@slock/slack";
import { apiDelete, apiGet, apiPut } from "@slock/slack/client";
import type { ChannelId, ChannelNotify } from "@slock/types";

const WIRE_NAMES = {
  desktop: "desktop",
  mobile: "mobile",
  muted: "muted",
  suppressAtChannel: "suppress_at_channel",
} satisfies Record<keyof ChannelNotify, string>;

export async function setChannelNotification(
  channelId: ChannelId,
  key: keyof ChannelNotify,
  value: string | boolean,
): Promise<void> {
  const data = await apiPut(`/api/channels/${channelId}/notifications`, {
    name: WIRE_NAMES[key],
    value: String(value),
  });
  if (!data.ok) throw replyError(data, "users.prefs.setNotifications failed");
}

export async function setHighlightWords(words: string[]): Promise<void> {
  const data = await apiPut("/api/preferences/highlight-words", { words });
  if (!data.ok) throw replyError(data, "users.prefs.set failed");
}

export async function fetchDndStatus(signal: AbortSignal): Promise<number | null> {
  const data = await apiGet<{ endtime: number | null }>("/api/dnd/snooze", signal);
  if (!data.ok) throw replyError(data, "dnd.info failed");
  return data.endtime ? data.endtime * 1000 : null;
}

export async function setDndSnooze(minutes: number): Promise<void> {
  const data = await apiPut("/api/dnd/snooze", { minutes });
  if (!data.ok) throw replyError(data, "dnd.setSnooze failed");
}

export async function endDndSnooze(): Promise<void> {
  const data = await apiDelete("/api/dnd/snooze");
  if (!data.ok) throw replyError(data, "dnd.endSnooze failed");
}
