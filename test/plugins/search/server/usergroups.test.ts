import { expect, test } from "bun:test";
import setup from "../../../../packages/plugins/src/search/server";
import { fakeSlackServer } from "../../../support/slackServer";

const slack = fakeSlackServer("search", setup);

test("sends the search term as keyword", async () => {
  await slack.request("/api/search/usergroups?query=%20design%20");

  expect(slack.sent("usergroups.search")).toMatchObject({ keyword: "design" });
});

test("maps groups and falls back when the name or handle is missing", async () => {
  slack.replies["usergroups.search"] = {
    ok: true,
    usergroups: [
      { handle: "design", id: "S1", name: "Design team", user_count: 4 },
      { handle: "ops", id: "S2" },
      { id: "S3" },
    ],
  };

  const { json } = await slack.request("/api/search/usergroups?query=d");

  expect(json.usergroups).toEqual([
    { handle: "design", id: "S1", memberCount: 4, title: "Design team" },
    { handle: "ops", id: "S2", memberCount: 0, title: "ops" },
    { handle: "", id: "S3", memberCount: 0, title: "S3" },
  ]);
});
