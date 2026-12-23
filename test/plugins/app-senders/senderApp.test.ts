import { beforeAll, describe, expect, test } from "bun:test";
import type { Block } from "@slock/types";
import {
  senderApp,
  trustedIdsOf,
} from "../../../packages/plugins/src/app-senders/client/senderApp";
import { mapMessage } from "../../../packages/slack/src/client/messages";
import { mapUser } from "../../../packages/slack/src/map/users";
import { RELAY_BOT_ID } from "../../../packages/slack/src/rawMessage";
import { startSlackHost, uid } from "../../support/slack";

beforeAll(() => {
  startSlackHost();
});

const people = [
  mapUser({ id: "U1", name: "ann", profile: {} }),
  mapUser({ id: "U2", is_bot: true, name: "tool", profile: { api_app_id: "A1", bot_id: "B2" } }),
  mapUser({ id: "U3", is_bot: true, name: "mcp", profile: { api_app_id: "A9" } }),
];
const userById = (id: string) => people.find((user) => user.id === id);
const footer: Block = {
  elements: [{ text: "*Sent using* <@U3>", type: "mrkdwn" }],
  type: "context",
};
const none = new Set<string>();

describe("senderApp", () => {
  test("a person without an app is not an app message", () => {
    const msg = mapMessage({ text: "hi", ts: "1.1", user: "U1" });
    expect(senderApp(msg, msg.blocks, userById, none)).toBeUndefined();
  });

  test("an app posting as itself points at itself", () => {
    const msg = mapMessage({ bot_id: "B2", text: "hi", ts: "1.1", user: "U2" });
    expect(senderApp(msg, msg.blocks, userById, none)).toMatchObject({
      profileId: "B2",
    });
  });

  test("an app posting as a person points at the app", () => {
    const msg = mapMessage({ bot_id: "B2", text: "hi", ts: "1.1", user: "U1" });
    expect(senderApp(msg, msg.blocks, userById, none)).toMatchObject({
      profileId: "B2",
      trusted: false,
    });
  });

  test("a relay message resolves to the sender and is trusted by id", () => {
    const msg = mapMessage({
      bot_id: RELAY_BOT_ID,
      metadata: { event_payload: { user: "U1" }, event_type: "slock_relay" },
      ts: "1.1",
    });
    expect(msg.userId).toBe(uid("U1"));
    expect(senderApp(msg, msg.blocks, userById, new Set([RELAY_BOT_ID]))).toMatchObject({
      trusted: true,
    });
  });

  test("the footer counts only when the app id matches", () => {
    const sent = mapMessage({ app_id: "A9", blocks: [footer], ts: "1.1", user: "U1" });
    expect(senderApp(sent, sent.blocks, userById, none)).toMatchObject({
      footerBlocks: 1,
      profileId: "U3",
    });
    const forged = mapMessage({ app_id: "A1", blocks: [footer], ts: "1.1", user: "U1" });
    expect(senderApp(forged, forged.blocks, userById, none)).toBeUndefined();
  });
});

describe("trustedIdsOf", () => {
  test("splits on commas and spaces and follows the setting", () => {
    let value = "B1, B2 U3";
    const ids = trustedIdsOf(() => value);
    expect([...ids()]).toEqual(["B1", "B2", "U3"]);
    expect(ids()).toBe(ids());
    value = "";
    expect(ids().size).toBe(0);
  });
});
