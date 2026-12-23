import { expect, test } from "bun:test";
import emoji from "../../../../packages/plugins/src/emoji/server";
import { fakeSlackServer } from "../../../support/slackServer";

const slack = fakeSlackServer("emoji-route", emoji);

test("a matching If-None-Match answers 304 with no body, a stale one gets the list", async () => {
  slack.replies["emoji.list"] = { emoji: { party: "https://img/party" }, ok: true };
  const first = await slack.request("/api/emoji");
  const etag = first.headers?.get("etag") ?? "";
  expect(first.status).toBe(200);
  expect(Object.keys(first.json.versions)).toEqual(["party"]);
  const same = await slack.request("/api/emoji", undefined, "GET", { "if-none-match": etag });
  expect(same.status).toBe(304);
  expect(same.json).toBeUndefined();
  const stale = await slack.request("/api/emoji", undefined, "GET", { "if-none-match": 'W/"old"' });
  expect(stale.status).toBe(200);
});
