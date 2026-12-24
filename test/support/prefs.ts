import type { UserPrefs } from "@slock/types";

export const userPrefs = (patch: Partial<UserPrefs> = {}): UserPrefs => ({
  channelNotifications: {},
  channelSections: {},
  emojiUse: {},
  frecency: {},
  globalNotifications: {
    desktop: "everything",
    desktopPushEnabled: true,
    keywords: [],
    mobile: "mentions_dms",
    mpdmDesktop: "everything",
    mpdmMobile: "everything",
    noTextInNotifications: false,
    pushIdleWait: 5,
    pushShowPreview: true,
    threadsEverything: false,
  },
  highlightWords: [],
  sectionCollapsed: {},
  sectionSidebar: {},
  sectionSort: {},
  vipOverridesDnd: false,
  vipUserIds: [],
  ...patch,
});
