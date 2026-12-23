import type { Setup } from "@slock/core";
import { lazyChunk, service } from "@slock/core/solid";

import { isNotificationKind } from "./classify";
import { createRuleStore } from "./rules/ruleStore";
import { createDesktopNotificationsStore } from "./store";

const view = lazyChunk(() => import("./views/NotificationsTab"));

const setup: Setup = (ctx) => {
  const prefs = service("prefs");
  const channels = service("channels");
  const shellView = service("conversations");
  const messages = service("messages");
  const rules = createRuleStore({ channels: channels.channels, prefs });
  const store = createDesktopNotificationsStore({
    activeView: shellView.activeView,
    decide: rules.decide,
    isChannelMuted: prefs.isChannelMuted,
    isChannelNotifyAll: prefs.isChannelNotifyAll,
    isDndActive: prefs.isDndActive,
    matchingHighlightWord: prefs.matchingHighlightWord,
    openChannelMessage: service("message-links").openChannelMessage,
    resolveChannel: channels.resolveChannel,
    senderOf: (channelId, ts) =>
      messages.messagesInChannel(channelId)?.find((message) => message.ts === ts)?.userId,
    userPrefs: () => service("bootstrap").userPrefs().data,
  });
  ctx.provide("notification-rules", rules);
  ctx.provide("notifications", store);
  ctx.add(
    "activity.hide",
    (item) => isNotificationKind(item.kind) && rules.decide(item) === "hide",
  );
  ctx.add("realtime.handler", {
    run: (event) => {
      if (event.type === "desktop_notification") void store.show(event);
    },
    types: ["desktop_notification"],
  });
  ctx.add("settings.tab", { id: "notifications", label: "Notifications", view }, { order: 10 });
};

export default setup;
