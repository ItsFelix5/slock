import type { Setup } from "@slock/core";
import { lazyChunk, service } from "@slock/core/solid";
import { createFocus } from "./store";
import FocusButton from "./views/FocusButton";

const view = lazyChunk(() => import("./views/FocusSection"));

const setup: Setup = (ctx) => {
  const groups = service("notification-groups");
  ctx.provide(
    "focus",
    createFocus({
      distractions: ctx.use("focus.distraction"),
      prefs: service("prefs"),
      overrideLevels: groups.overrideLevels,
      users: service("users"),
    }),
  );
  ctx.add("sidebar.toolbar", FocusButton, { order: 10 });
  ctx.add("notifications.section", view, { order: 20 });
};

export default setup;
