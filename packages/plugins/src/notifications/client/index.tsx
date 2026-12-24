import type { Setup } from "@slock/core";
import { lazyChunk, service } from "@slock/core/solid";

import { isNotificationKind } from "../protocol/classify";
import { createSenderLog } from "../protocol/senders";
import { createDesktopNotificationsStore } from "./store";

const view = lazyChunk(() => import("./views/NotificationsTab"));

const setup: Setup = (ctx) => {
  const prefs = service("prefs");
  const channels = service("channels");
  const shellView = service("conversations");
  const groups = service("notification-groups");
  const senders = createSenderLog();
  const store = createDesktopNotificationsStore({
    activeView: shellView.activeView,
    allows: (sample) => groups.allows("alert", sample),
    isChannelNotifyAll: prefs.isChannelNotifyAll,
    highlightWords: () => prefs.highlightWords(),
    openChannelMessage: service("message-links").openChannelMessage,
    resolveChannel: channels.resolveChannel,
    senderOf: senders.senderOf,
    userPrefs: () => service("bootstrap").userPrefs().data,
  });
  ctx.provide("notifications", store);
  ctx.add("activity.hide", (item) => isNotificationKind(item.kind) && !groups.allows("show", item));
  ctx.add("realtime.handler", {
    run: (event) => {
      if (event.type === "message") senders.record(event.channel ?? "", event.ts, event.user);
      if (event.type === "desktop_notification") void store.show(event);
    },
    types: ["message", "desktop_notification"],
  });
  ctx.add("settings.tab", { id: "notifications", label: "Notifications", view }, { order: 10 });
};

export default setup;
