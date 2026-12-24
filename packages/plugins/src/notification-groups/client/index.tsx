import type { Setup } from "@slock/core";
import { lazyChunk, service } from "@slock/core/solid";
import { createNotificationGroups } from "./store";

const view = lazyChunk(() => import("./views/GroupsSection"));

const setup: Setup = (ctx) => {
  const bootstrap = service("bootstrap");
  ctx.provide(
    "notification-groups",
    createNotificationGroups({
      channels: service("channels"),
      overlayUserPrefs: bootstrap.overlayUserPrefs,
      prefs: service("prefs"),
      userPrefs: () => bootstrap.userPrefs().data,
    }),
  );
  ctx.add("notifications.section", view, { order: 10 });
};

export default setup;
