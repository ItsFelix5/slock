import { expect, test } from "bun:test";
import { parseMagicLogin } from "../../../packages/plugins/src/browser-login/protocol/link";
import {
  credentialsFor,
  redeem,
  teamsOf,
} from "../../../packages/plugins/src/browser-login/server/redeem";
import { createFakeEnv } from "../../support/core";

const link = "slack://T0000000001/magic-login/abc-123";
const team = { token: "xoxc-team", url: "https://acme.slack.com/" };
const page = (teams: object) =>
  `<script>localStorage.setItem("localConfig_v2", JSON.stringify(${JSON.stringify({
    note: "a); b",
    teams,
  })}));</script>`;

test("reads only Slack's sign-in links", () => {
  expect(parseMagicLogin(link)).toEqual({ team: "T0000000001", token: "abc-123" });
  for (const other of [
    "slack://open",
    "slack://channel?id=C1",
    "https://T1/magic-login/abc",
    "slack://T1/magic-login/",
    "slack://evil.example/magic-login/abc",
  ])
    expect(parseMagicLogin(other)).toBeUndefined();
});

test("trades the link for a cookie, then reads that workspace's token", async () => {
  const env = createFakeEnv();
  const asked: { cookie: string | null; url: string }[] = [];
  env.fetch.respond(/./, ({ init, url }) => {
    asked.push({ cookie: new Headers(init?.headers).get("cookie"), url });
    return url.includes("loginMagicBulk")
      ? new Response("{}", { headers: { "set-cookie": "d=xoxd-new%3D; Path=/; HttpOnly" } })
      : new Response(page({ T0000000001: team }));
  });
  expect(await redeem(env, link)).toEqual({
    domain: "acme.slack.com",
    route: "T0000000001:T0000000001",
    slackSession: "xoxd-new%3D",
    token: "xoxc-team",
  });
  expect(asked[0]?.url).toContain("magic_tokens=z-app-T0000000001-abc-123");
  expect(asked[1]?.cookie).toBe("d=xoxd-new%3D");
});

test("says so when Slack gives no session for the link", async () => {
  const env = createFakeEnv();
  env.fetch.respond(/./, new Response("{}"));
  await expect(redeem(env, link)).rejects.toThrow("works once");
});

test("reads the config whether or not another call closes around it", () => {
  const config = JSON.stringify({ teams: { T0000000001: team } });
  for (const body of [`JSON.stringify(${config});`, `save(JSON.stringify(${config}));`])
    expect(Object.keys(teamsOf(body) ?? {})).toEqual(["T0000000001"]);
  expect(teamsOf("nothing here")).toBeNull();
});

test("uses the organisation's address for a workspace inside one", () => {
  const teams = teamsOf(
    page({
      E0000000009: { token: "xoxc-org", url: "https://org.enterprise.slack.com/" },
      T0000000001: { ...team, enterprise_id: "E0000000009" },
    }),
  );
  expect(credentialsFor(teams ?? {}, "T0000000001", "xoxd-1")).toMatchObject({
    domain: "org.enterprise.slack.com",
    route: "E0000000009:E0000000009",
    token: "xoxc-org",
  });
  expect(() => credentialsFor(teams ?? {}, "T0000000002", "xoxd-1")).toThrow("did not list");
});

test("refuses a token that would be sent somewhere else", () => {
  const teams = { T0000000001: { token: "xoxc-1", url: "https://evil.example/" } };
  expect(() => credentialsFor(teams, "T0000000001", "xoxd-1")).toThrow();
});
