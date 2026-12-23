import { expect, test } from "bun:test";
import { channelPreloads } from "../../../../packages/plugins/src/messages/server/preload";
import { threadPreloads } from "../../../../packages/plugins/src/threads/server/preload";

const path = "/C0123456789/C0123456789~1700000000.000100!";

test("a channel with an open thread preloads both panes", () => {
  expect(channelPreloads(path)).toEqual([
    "/api/channels/C0123456789/view",
    "/api/channels/C0123456789/messages?limit=40",
  ]);
  expect(threadPreloads(path)).toEqual([
    "/api/channels/C0123456789/threads/1700000000.000100/messages?limit=50&oldest=1700000000.000100&inclusive=true",
  ]);
});
