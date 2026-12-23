import { afterEach, describe, expect, test } from "bun:test";
import setup from "../../../../packages/plugins/src/messages/server";
import { fakeSlackServer } from "../../../support/slackServer";

const server = fakeSlackServer("messages", setup);
const files = [{ filename: "a.txt", length: 2 }];
const upload = () => server.request("/api/channels/C1/messages/broadcast/uploads", { files });
const command = () => JSON.parse(server.sent("chat.command").text ?? "{}");

const relayUrl = Bun.env.SLOCK_RELAY_URL;
afterEach(() => {
  Bun.env.SLOCK_RELAY_URL = relayUrl;
});

describe("reserving uploads for an @channel message", () => {
  test("asks through the signed command, then collects that reservation from the relay", async () => {
    Bun.env.SLOCK_RELAY_URL = "https://relay.test/";
    const { status } = await upload();
    const { uploadId, ...sent } = command();
    expect(sent).toEqual({ action: "reserve", files });
    expect(server.slackMethods()).toEqual(["chat.command", `/uploads/${uploadId}`]);
    expect(status).toBe(200);
  });

  test("fails before sending anything without a relay url", async () => {
    Bun.env.SLOCK_RELAY_URL = "";
    const { json, status } = await upload();
    expect([status, json.error]).toEqual([501, "relay_files_unavailable"]);
    expect(server.calls).toEqual([]);
  });
});

test("an @channel post forwards its upload id to the relay", async () => {
  await server.request("/api/channels/C1/messages/broadcast", { text: "hi", uploadId: "u1" });
  expect(command()).toEqual({ action: "post", text: "hi", uploadId: "u1" });
});

test("removing a broadcast deletes only its channel copy", async () => {
  await server.request("/api/channels/C1/messages/1.1", { broadcastOnly: true }, "DELETE");
  expect(server.sent("chat.delete")).toMatchObject({
    broadcast_delete: "true",
    channel: "C1",
    ts: "1.1",
  });
});

test("deleting a message sends no broadcast flag", async () => {
  await server.request("/api/channels/C1/messages/1.1", undefined, "DELETE");
  const sent = server.sent("chat.delete");
  expect(sent).toMatchObject({ channel: "C1", ts: "1.1" });
  expect(sent).not.toHaveProperty("broadcast_delete");
});
