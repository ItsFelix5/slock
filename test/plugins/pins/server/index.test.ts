import { expect, test } from "bun:test";
import setup from "../../../../packages/plugins/src/pins/server/index";
import { fakeSlackServer } from "../../../support/slackServer";

const { replies, request } = fakeSlackServer("pins", setup);

test("a pinned file is listed under the time it was pinned", async () => {
  replies["pins.list"] = {
    items: [{ created: 1700, file: { id: "F1", name: "a.png" }, type: "file" }],
    ok: true,
  };
  const { json } = await request("/api/channels/C1/pins");
  expect(json.items).toEqual([{ file: { id: "F1", name: "a.png" }, ts: "1700" }]);
});
