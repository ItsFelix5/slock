import { describe, expect, test } from "bun:test";
import { perform, reserve, uploadOwner } from "../../packages/relay/src/actions";
import { holdUploads } from "../../packages/relay/src/uploads";
import { fakeSlackBot } from "./slackBot";

const bot = fakeSlackBot({
  "admin.roles.entity.listAssignments": { role_assignments: [{ users: ["U1"] }] },
  "files.completeUploadExternal": { files: [{ permalink: "https://s/F1" }] },
  "files.getUploadURLExternal": { file_id: "F1", upload_url: "https://up/F1" },
  "users.info": { user: { id: "U1", name: "felix" } },
});

async function hold(id: string) {
  const uploads = reserve("T1", "C1", "U1", [{ filename: "a.txt", length: 2 }]);
  holdUploads(id, uploadOwner("T1", "U1"), uploads);
  await uploads;
}

const post = (uploadId: string, userId = "U1") =>
  perform("T1", "C1", userId, { action: "post", text: "hi", unfurl: [], uploadId });

describe("posting reserved files", () => {
  test("completes them and attaches each through a hidden link", async () => {
    await hold("a");
    expect(await post("a")).toBeUndefined();
    expect(bot.sent("files.completeUploadExternal")).toEqual([
      { files: '[{"id":"F1","title":"a.txt"}]' },
    ]);
    expect(bot.sent("chat.postMessage")).toEqual([
      {
        channel: "C1",
        metadata: '{"event_payload":{"user":"U1"},"event_type":"slock_relay"}',
        text: "hi<https://s/F1| >",
        unfurl_links: "false",
        username: "felix",
      },
    ]);
  });

  test("works once", async () => {
    await hold("b");
    await post("b");
    expect(await post("b")).toBe("upload_expired");
  });

  test("only for a channel manager", async () => {
    expect(await reserve("T1", "C1", "U2", [])).toBe("not_a_channel_manager");
    await hold("c");
    expect(await post("c", "U2")).toBe("not_a_channel_manager");
    expect(bot.sent("chat.postMessage")).toEqual([]);
  });

  test("never hands them to another user", async () => {
    holdUploads("d", uploadOwner("T1", "U9"), Promise.resolve([]));
    expect(await post("d")).toBe("upload_expired");
  });
});
