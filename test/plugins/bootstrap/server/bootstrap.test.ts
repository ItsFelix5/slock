import { describe, expect, test } from "bun:test";
import type { Setup } from "@slock/core";
import bootstrap from "../../../../packages/plugins/src/bootstrap/server";
import prefs from "../../../../packages/plugins/src/prefs/server";
import unread from "../../../../packages/plugins/src/unread/server";
import { fakeSlackServer } from "../../../support/slackServer";

const setup: Setup = async (ctx) => {
  await bootstrap(ctx);
  await prefs(ctx);
  await unread(ctx);
};

const slack = fakeSlackServer("bootstrap-test", setup);
const SLACK_CALL_MS = 150;

describe("bootstrap server", () => {
  test("the aggregate holds only required parts and never reports pending", async () => {
    slack.replies["client.userBoot"] = { ok: true, self: { id: "U1" } };
    slack.replies["client.counts"] = { channels: [], ok: true };
    const { json } = await slack.request("/api/bootstrap");
    expect(json.self.id).toBe("U1");
    expect(json.pending).toBeUndefined();
    expect(slack.slackMethods()).toEqual(["client.userBoot"]);
  });

  test("parallel part requests cost one Slack hop even when the part is slow", async () => {
    slack.setDelay(SLACK_CALL_MS);
    const started = performance.now();
    await Promise.all([
      slack.request("/api/bootstrap"),
      slack.request("/api/counts"),
      slack.request("/api/bootstrap/notification_prefs"),
    ]);
    const elapsed = performance.now() - started;
    expect(slack.slackMethods().sort()).toEqual([
      "client.counts",
      "client.userBoot",
      "users.prefs.get",
    ]);
    expect(elapsed).toBeLessThan(SLACK_CALL_MS * 2);
  });

  test("a failing part is reported under its name", async () => {
    slack.replies["client.userBoot"] = { error: "ratelimited", ok: false, retry_after: "3" };
    const { json } = await slack.request("/api/bootstrap");
    expect(json.error.bootstrap).toBe("ratelimited");
  });
});
