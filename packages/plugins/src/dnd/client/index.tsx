import type { Setup } from "@slock/core";
import { gatewayHandler } from "@slock/plugins/realtime/client/api";
import { isUserId } from "@slock/slack";
import { userDnd } from "./queries";
import UserDnd from "./UserDnd";

const setup: Setup = (ctx) => {
  ctx.add("profile.meta", UserDnd, { order: 20 });
  ctx.add(
    "realtime.handler",
    gatewayHandler(["dnd_updated_user", "dnd_invalidated"], (event) => {
      if (event.user && isUserId(event.user)) userDnd.invalidate(event.user);
    }),
  );
};

export default setup;
