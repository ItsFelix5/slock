import type { Setup } from "@slock/core";
import { errorResponse } from "@slock/plugins/slack/server/api/jsonResponse";
import type { Route } from "@slock/plugins/slack/server/api/router";
import { mutate, route, routes } from "@slock/plugins/slack/server/api/router";

const list: Route[] = [
  route("PUT", "channels/:id/notifications", async (ctx) => {
    const { name, value } = await ctx.body.json<{ name?: string; value?: string }>();
    if (!(name && value)) return errorResponse("invalid_notification_pref", 400);
    return mutate(
      "users.prefs.setNotifications",
      { channel_id: ctx.params.id, global: "false", name, value },
      ctx,
    );
  }),
];

const setup: Setup = (ctx) => {
  ctx.add("http", routes(list));
};

export default setup;
