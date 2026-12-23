import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { runHttp } from "@slock/core/http";
import { setHost } from "@slock/core/services";
import setup, { MAX_LAST_SEEN } from "../../../../packages/plugins/src/last-seen/server";
import type { Credentials } from "../../../../packages/plugins/src/slack/server/api/auth";
import { createFakeEnv, type FakeEnv } from "../../../support/core";

const creds: Credentials = { domain: "a.slack.com", route: "T1", slackSession: "s", token: "t" };

let env: FakeEnv;
let host: ReturnType<typeof createHost>;

beforeEach(async () => {
  env = createFakeEnv();
  host = createHost({ env });
  setHost(host);
  await host.register({ id: "last-seen", setup });
});

afterEach(() => host.stop());

const active = (user: string) => {
  for (const hook of host.items("realtime.event")) {
    hook.handle({ presence: "active", type: "presence_change", user }, creds);
  }
};

async function lastSeen(user: string) {
  const url = new URL(`http://slock.test/api/users/${user}/last-seen`);
  const res = await runHttp(host.items("http"), {
    creds,
    req: new Request(url),
    upgrade: () => false,
    url,
  });
  return (await res?.json())?.lastSeen;
}

test("records when a user was last active", async () => {
  active("U1");
  expect(await lastSeen("U1")).toBe(env.now());
  expect(await lastSeen("U2")).toBeNull();
});

const id = (i: number) => `U${i.toString(36).toUpperCase()}`;

test("the longest idle users are forgotten past the bound, active ones stay", async () => {
  for (let i = 0; i < MAX_LAST_SEEN; i++) active(id(i));
  env.advance(1000);
  active(id(0));
  active("UNEW");
  expect(await lastSeen(id(0))).toBe(env.now());
  expect(await lastSeen("UNEW")).toBe(env.now());
  expect(await lastSeen(id(1))).toBeNull();
  expect(await lastSeen(id(MAX_LAST_SEEN - 1))).not.toBeNull();
});
