import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost } from "@slock/core/services";
import { listInstalledApps } from "../../../../packages/plugins/src/installed-apps/server/installedApps";
import { createFakeEnv } from "../../../support/core";
import { uid } from "../../../support/slack";
import { creds } from "../../../support/slackServer";

let env: ReturnType<typeof createFakeEnv>;
let host: ReturnType<typeof createHost>;

beforeEach(async () => {
  env = createFakeEnv();
  host = createHost({ env });
  setHost(host);
  await host.register({
    id: "slack",
    setup: (ctx) => ctx.provide("slack.inFlight", { pending: new Map() }),
  });
});

afterEach(async () => {
  await host.stop();
});

const app = (id: string) => ({ id, name: id });

describe("listInstalledApps", () => {
  test("follows cursors and merges pages", async () => {
    env.fetch.respond(/admin\.apps\.installed\.list/, ({ init }) =>
      Response.json(
        new URLSearchParams(String(init?.body)).get("cursor")
          ? { apps: [app("A2")], ok: true }
          : { apps: [app("A1")], ok: true, response_metadata: { next_cursor: "c1" } },
      ),
    );
    const reply = await listInstalledApps(uid("U1"), creds);
    expect(reply.ok && reply.apps.map((a) => a.id)).toEqual(["A1", "A2"]);
  });

  test("stops at the page cap and reports truncation", async () => {
    env.fetch.respond(/admin\.apps\.installed\.list/, ({ init }) => {
      const cursor = new URLSearchParams(String(init?.body)).get("cursor") ?? "";
      return Response.json({
        apps: [app(`A${cursor}`)],
        ok: true,
        response_metadata: { next_cursor: `${cursor}x` },
      });
    });
    const reply = await listInstalledApps(uid("U1"), creds);
    expect(reply.ok && reply.truncated).toBe(true);
    expect(env.fetch.calls.length).toBe(3);
  });

  test("stops when Slack repeats a cursor", async () => {
    env.fetch.respond(/admin\.apps\.installed\.list/, () =>
      Response.json({ apps: [app("A1")], ok: true, response_metadata: { next_cursor: "same" } }),
    );
    const reply = await listInstalledApps(uid("U1"), creds);
    expect(reply).toEqual({ error: "repeated_cursor", ok: false });
    expect(env.fetch.calls.length).toBe(2);
  });
});
