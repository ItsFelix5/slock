import { beforeEach, expect, test } from "bun:test";
import { fetchPermalinkMessage } from "../../../../packages/plugins/src/slack/client/api/messages";
import { createFakeEnv, type FakeEnv } from "../../../support/core";
import { startQueryHost } from "../../../support/queryHost";
import { ch, stamp } from "../../../support/slack";

let env: FakeEnv;

beforeEach(async () => {
  env = createFakeEnv();
  await startQueryHost(env);
});

test("a root message is read from a one message history window", async () => {
  env.fetch.respond(/^\/api\/channels\/C1\/messages\?/, () =>
    Response.json({
      messages: [{ text: "hi", ts: "2.000000", type: "message", user: "U1" }],
      ok: true,
    }),
  );
  const message = await fetchPermalinkMessage(ch("C1"), stamp("2.000000"), stamp("2.000000"));
  expect(message?.text).toBe("hi");
  const url = new URL(env.fetch.calls[0]?.url ?? "", "http://x");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    inclusive: "true",
    latest: "2.000000",
    limit: "1",
    oldest: "2.000000",
  });
});

test("a message Slack does not return is undefined", async () => {
  env.fetch.respond(/^\/api\/channels\/C1\/messages\?/, () =>
    Response.json({ messages: [], ok: true }),
  );
  expect(
    await fetchPermalinkMessage(ch("C1"), stamp("2.000000"), stamp("2.000000")),
  ).toBeUndefined();
});
