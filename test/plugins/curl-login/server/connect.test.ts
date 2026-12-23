import { describe, expect, test } from "bun:test";
import setup from "../../../../packages/plugins/src/curl-login/server";
import { fakeSlackServer } from "../../../support/slackServer";

const slack = fakeSlackServer("curl-login", setup);

const curl = "curl 'https://team.slack.com/api/x?slack_route=T1' -b 'd=xoxd-1' -d 'token=xoxc-1'";

describe("connect", () => {
  test("a session Slack rejects is reported, not saved", async () => {
    slack.replies["users.profile.get"] = { error: "invalid_auth", ok: false };
    const { json, status } = await slack.request("/api/curl-login/connect", { curl });
    expect(status).toBe(400);
    expect(json).toEqual({ error: "Slack login failed: invalid_auth" });
  });

  test("a working session is accepted", async () => {
    slack.replies["users.profile.get"] = { ok: true, profile: { real_name: "Sam" } };
    const { status } = await slack.request("/api/curl-login/connect", { curl });
    expect(status).toBe(200);
  });
});
