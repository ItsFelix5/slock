import { expect, test } from "bun:test";
import setup from "../../../../packages/plugins/src/profile/server/index";
import { fakeSlackServer } from "../../../support/slackServer";

const { replies, request, sent } = fakeSlackServer("profile", setup);

test("saving a profile returns the profile Slack now holds", async () => {
  replies["users.profile.set"] = { ok: true, profile: { title: "Old title" } };
  const { json, status } = await request(
    "/api/profile",
    { profile: { title: "New title" } },
    "PUT",
  );
  expect(status).toBe(200);
  expect(json.profile.title).toBe("Old title");
  expect(sent("users.profile.set").profile).toBe('{"title":"New title"}');
});

test("a refused profile save is an error", async () => {
  replies["users.profile.set"] = { error: "not_allowed_token_type", ok: false };
  const { json, status } = await request("/api/profile", { profile: { title: "x" } }, "PUT");
  expect(status).not.toBe(200);
  expect(json.error).toBe("not_allowed_token_type");
});
