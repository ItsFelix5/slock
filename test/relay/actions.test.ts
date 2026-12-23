import { describe, expect, test } from "bun:test";
import { perform } from "../../packages/relay/src/actions";
import { fakeSlackBot } from "./slackBot";

const message = {
  files: [{ id: "F1" }, { id: "F2" }],
  ts: "5.5",
  metadata: { event_payload: { user: "U1" } },
};
const bot = fakeSlackBot({ "conversations.replies": { messages: [message] } });
const edit = (change: { text: string; fileIds?: string[] }) =>
  perform("T1", "C1", "U1", { action: "edit", ts: "5.5", ...change });

describe("editing a relayed message", () => {
  test("replaces text and blocks", async () => {
    await edit({ text: "new" });
    expect(bot.sent("chat.update")).toEqual([{ channel: "C1", text: "new", ts: "5.5" }]);
  });

  test("sends a reply to the channel without touching its content", async () => {
    await perform("T1", "C1", "U1", { action: "edit", replyBroadcast: true, ts: "5.5" });
    expect(bot.sent("chat.update")).toEqual([
      { channel: "C1", reply_broadcast: "true", ts: "5.5" },
    ]);
  });

  test("sends file ids only when files were removed", async () => {
    await edit({ fileIds: ["F1", "F2"], text: "same" });
    await edit({ fileIds: ["F2"], text: "one" });
    await edit({ fileIds: [], text: "none" });
    expect(bot.sent("chat.update").map((params) => params.file_ids)).toEqual([undefined, "F2", ""]);
  });

  test("refuses new files instead of dropping them", async () => {
    expect(await edit({ fileIds: ["F1", "F9"], text: "x" })).toBe("files_cant_be_added");
    expect(bot.sent("chat.update")).toEqual([]);
  });

  test("only touches messages the user relayed", async () => {
    message.metadata.event_payload.user = "U2";
    const error = await edit({ text: "x" });
    message.metadata.event_payload.user = "U1";
    expect(error).toBe("cant_update_message");
    expect(bot.sent("chat.update")).toEqual([]);
  });
});
