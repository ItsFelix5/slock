import { describe, expect, test } from "bun:test";
import setup from "../../../../packages/plugins/src/huddles/server";
import { inviteTrim, roomEventTrim } from "../../../../packages/plugins/src/huddles/server/events";
import { creds, fakeSlackServer } from "../../../support/slackServer";

const slack = fakeSlackServer("huddles", setup);

const FREE_WILLY = {
  attendee: { AttendeeId: "att", ExternalUserId: "T1-R1-U1", JoinToken: "secret" },
  meeting: {
    MediaPlacement: {
      AudioHostUrl: "host:3478",
      EventIngestionUrl: "https://data.svc.ingest.chime.aws",
      SignalingUrl: "wss://signal.chime.aws/control/m",
    },
  },
};
const MEDIA = {
  attendeeId: "att",
  audioHost: "host:3478",
  joinToken: "secret",
  signalingUrl: "wss://signal.chime.aws/control/m",
};

describe("joining", () => {
  test("returns the room and only the media fields the client dials with", async () => {
    slack.replies["rooms.join"] = {
      call: { call_id: "R1", free_willy: FREE_WILLY },
      canvas: { root_thread_ts: "1.5" },
      huddle: { id: "R1", participants: [], prototypes: {} },
      ok: true,
    };
    const { json } = await slack.request("/api/huddles/channels/C1/join", { region: "eu-west-3" });
    expect(json).toEqual({
      media: MEDIA,
      room: { id: "R1", participants: [], thread_root_ts: "1.5" },
    });
    expect(slack.sent("rooms.join")).toMatchObject({ channel_id: "C1", regions: "eu-west-3" });
  });

  test("a join without Chime media is an error, not a silent call", async () => {
    slack.replies["rooms.join"] = { huddle: { id: "R1" }, ok: true };
    const { json, status } = await slack.request("/api/huddles/channels/C1/join", {});
    expect([status, json.error]).toEqual([502, "huddle_media_unavailable"]);
  });

  test("Slack's refusal reaches the client", async () => {
    slack.replies["rooms.join"] = { error: "permission_denied", ok: false };
    const { json } = await slack.request("/api/huddles/channels/C1/join", {});
    expect(json.error).toBe("permission_denied");
  });
});

describe("gateway events", () => {
  test("a room event names its channel with or without the huddle block", () => {
    const event = { room: { channels: ["C1"], id: "R1" }, type: "sh_room_join", user: "U1" };
    expect(roomEventTrim.trim(event, creds)).toMatchObject({ channel_id: "C1", user: "U1" });
    const direct = { ...event, huddle: { channel_id: "D1" } };
    expect(roomEventTrim.trim(direct, creds)).toMatchObject({ channel_id: "D1" });
    expect(roomEventTrim.trim({ type: "sh_room_join" }, creds)).toBeNull();
  });

  test("an invite keeps its own way in for guests", () => {
    const event = {
      call_id: "R1",
      channel_id: "D1",
      free_willy: FREE_WILLY,
      type: "huddle_invite",
    };
    expect(inviteTrim.trim(event, creds)).toMatchObject({ call_id: "R1", media: MEDIA });
  });
});
