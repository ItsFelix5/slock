import { jsonResponse, slackErrorResponse } from "@slock/plugins/slack/server/api/jsonResponse";
import { route } from "@slock/plugins/slack/server/api/router";
import { callSlack } from "@slock/plugins/slack/server/api/slackClient";

export const teamNameRoutes = [
  route("GET", "teams/:id", async (ctx) => {
    const data = await callSlack<{ teams: { name: string }[] }>(
      "team.info",
      { include_unlisted_if_admin: "false", teams: ctx.params.id },
      ctx.creds,
    );
    if (!data.ok) return slackErrorResponse(data, "team.info");
    return jsonResponse({ name: data.teams[0]?.name, ok: true });
  }),
];
