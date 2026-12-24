import { service } from "@slock/core/solid";
import { isUserId, parseChannelId, replyError, slackErrorOf } from "@slock/slack";
import { apiGet } from "@slock/slack/client";
import type {
  BootstrapPayload,
  ChannelId,
  ChannelNotify,
  NotifyLevel,
  SectionSort,
  UserPrefs,
} from "@slock/types";

const env = service("env");

type FrecencyEntry = { count: number; id: string; lastVisit: number };
type NotificationOverride = {
  desktop?: string;
  mobile?: string;
  muted?: boolean;
  suppress_at_channel?: boolean;
  temp_mute_expiration_ts?: number;
};
type NotificationPrefs = {
  channels?: Record<string, NotificationOverride>;
  global?: {
    global_desktop?: string;
    global_desktop_push_enabled?: boolean;
    global_keywords?: string;
    global_mobile?: string;
    global_mpdm_desktop?: string;
    global_mpdm_mobile?: string;
    mobile_sound?: string;
    no_text_in_notifications?: boolean;
    push_idle_wait?: number | string;
    push_show_preview?: boolean;
    threads_everything?: boolean;
  };
};
type SectionPref = { collapsed?: boolean; sidebar?: string; sort?: string };

const level = (value: string | undefined): NotifyLevel | undefined =>
  value === "everything" || value === "mentions_dms" || value === "nothing" ? value : undefined;

function parsePref<T>(raw: string | undefined): T | null {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function fetchPrefsPayload(signal?: AbortSignal): Promise<BootstrapPayload> {
  const data = await apiGet<BootstrapPayload>("/api/bootstrap/notification_prefs", signal);
  if (!data.ok) throw replyError(data, "users.prefs.get failed");
  return data;
}

export function mapUserPrefs(data: BootstrapPayload): UserPrefs {
  if (data.error?.notification_prefs) {
    throw slackErrorOf({
      code: data.error.notification_prefs,
      fallback: "users.prefs.get failed",
      retryAfter: data.retry_after?.notification_prefs,
    });
  }
  const emojiUse = parsePref<Record<string, number>>(data.emoji_use) ?? {};

  const frecency: UserPrefs["frecency"] = {};
  for (const { count, id, lastVisit } of Object.values(
    parsePref<Record<string, FrecencyEntry>>(data.frecency) ?? {},
  )) {
    frecency[id] = { count, lastVisit };
  }

  const allNotifications = parsePref<NotificationPrefs>(data.notification_prefs) ?? {};
  const notificationGlobal = allNotifications.global ?? {};
  const globalKeywords = (notificationGlobal.global_keywords ?? "")
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean);

  const highlightWords = globalKeywords;
  const globalNotifications = {
    desktop: level(notificationGlobal.global_desktop) ?? "mentions_dms",
    desktopPushEnabled: notificationGlobal.global_desktop_push_enabled !== false,
    keywords: globalKeywords,
    mobile: level(notificationGlobal.global_mobile) ?? "mentions_dms",
    mobileSound: notificationGlobal.mobile_sound,
    mpdmDesktop: level(notificationGlobal.global_mpdm_desktop) ?? "mentions_dms",
    mpdmMobile: level(notificationGlobal.global_mpdm_mobile) ?? "mentions_dms",
    noTextInNotifications: !!notificationGlobal.no_text_in_notifications,
    pushIdleWait: Number(notificationGlobal.push_idle_wait) || 0,
    pushShowPreview: notificationGlobal.push_show_preview !== false,
    threadsEverything: !!notificationGlobal.threads_everything,
  };
  const now = env.now();
  const channelNotifications: Record<ChannelId, ChannelNotify> = {};
  for (const [id, override] of Object.entries(allNotifications.channels ?? {})) {
    channelNotifications[parseChannelId(id)] = {
      desktop: level(override.desktop),
      mobile: level(override.mobile),
      muted: !!override.muted || (override.temp_mute_expiration_ts ?? 0) * 1000 > now,
      suppressAtChannel: !!override.suppress_at_channel,
    };
  }

  const parsedSectionPrefs = parsePref<Record<string, SectionPref | null>>(data.channel_sections);
  const sectionSort: Record<string, SectionSort> = {};
  const sectionSidebar: Record<string, "hid" | "active" | "all"> = {};
  const sectionCollapsed: Record<string, boolean> = {};
  const channelSections: Record<string, Record<string, unknown>> = {};
  for (const [id, value] of Object.entries(parsedSectionPrefs ?? {})) {
    if (!value) continue;
    channelSections[id] = { ...value };
    if (value.sort === "default") sectionSort[id] = "default";
    if (value.sort === "recent" || value.sort === "priority") sectionSort[id] = "recent";
    if (value.sidebar === "hid" || value.sidebar === "active" || value.sidebar === "all")
      sectionSidebar[id] = value.sidebar;
    if (typeof value.collapsed === "boolean") sectionCollapsed[id] = value.collapsed;
  }
  return {
    clock24: data.time24,
    frecency,
    channelNotifications,
    emojiUse,
    globalNotifications,
    highlightWords,
    vipOverridesDnd: !!data.priority_dnd_override,
    vipUserIds: (data.vip_users ?? "").split(",").filter(isUserId),
    sectionSort,
    sectionSidebar,
    sectionCollapsed,
    channelSections,
  };
}
