import type { Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import { gatewayHandler } from "@slock/plugins/realtime/client/api";
import { isUserId } from "@slock/slack";
import { createUsersStore } from "./store";

const setup: Setup = (ctx) => {
  const bootstrap = service("bootstrap");
  const store = createUsersStore({
    currentUserBase: () => bootstrap.bootstrap().data?.currentUser,
    isSelfOnline: service("realtime").isSelfOnline,
    panes: service("shell.panes"),
    updateCurrentUser: (changes) =>
      bootstrap
        .overlayBootstrap((boot) => ({ ...boot, currentUser: { ...boot.currentUser, ...changes } }))
        .commit(),
  });
  ctx.provide("users", store);
  ctx.add("conversations.opened", () => store.closeUserProfile());
  ctx.add(
    "realtime.handler",
    gatewayHandler(["user_invalidated"], (event) => {
      const ids = event.users ?? (event.user ? [event.user] : []);
      for (const id of ids.filter(isUserId)) store.invalidateUser(id);
    }),
  );
  ctx.add(
    "realtime.handler",
    gatewayHandler(["user_change"], ({ user }) => store.applyUserChange(user)),
  );
  ctx.add(
    "realtime.handler",
    gatewayHandler(["bot_added", "bot_changed"], (event) => {
      if (event.bot.id && isUserId(event.bot.id)) store.invalidateUser(event.bot.id);
    }),
  );
};

export default setup;
