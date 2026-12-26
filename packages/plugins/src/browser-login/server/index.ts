import type { Setup } from "@slock/core";
import { route, routes } from "@slock/plugins/slack/server/api/router";
import { connectAccount } from "@slock/plugins/slack/server/api/session";
import { redeem } from "./redeem";

const setup: Setup = (ctx) => {
  const env = ctx.get("env");
  ctx.add(
    "http",
    routes([
      route("POST", "browser-login/connect", async (request) => {
        const { link } = await request.body.json<{ link: string }>();
        return connectAccount(request.cookie, await redeem(env, String(link)));
      }),
    ]),
  );
};

export default setup;
