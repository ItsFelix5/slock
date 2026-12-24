import type { Setup } from "@slock/core";
import { errorResponse } from "@slock/plugins/slack/server/api/jsonResponse";
import type { Route } from "@slock/plugins/slack/server/api/router";
import { mutate, prefWrite, route, routes } from "@slock/plugins/slack/server/api/router";

const list: Route[] = [
  route("PUT", "users/:id/vip", (ctx) =>
    mutate("users.priority.add", { user: ctx.params.id }, ctx),
  ),
  route("DELETE", "users/:id/vip", (ctx) =>
    mutate("users.priority.remove", { user: ctx.params.id }, ctx),
  ),
  route("PUT", "vips/dnd-override", async (ctx) => {
    const { enabled } = await ctx.body.json<{ enabled?: boolean }>();
    if (enabled === undefined) return errorResponse("invalid_enabled", 400);
    return prefWrite("priority_dnd_override", String(enabled), ctx);
  }),
];

const setup: Setup = (ctx) => {
  ctx.add("http", routes(list));
};

export default setup;
