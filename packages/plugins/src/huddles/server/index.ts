import type { Setup } from "@slock/core";
import {
  errorResponse,
  jsonResponse,
  slackErrorResponse,
} from "@slock/plugins/slack/server/api/jsonResponse";
import { mutate, type Route, route, routes } from "@slock/plugins/slack/server/api/router";
import { callSlack } from "@slock/plugins/slack/server/api/slackClient";
import { trimRoom } from "@slock/plugins/slack/server/api/trim/slackHuddles";
import type { RawRoom } from "@slock/types";
import { inviteCancelTrim, inviteTrim, roomEventTrim } from "./events";
import { huddleMedia, type RawFreeWilly } from "./media";

const CHIME_SIGNALING = "wss://*.chime.aws";
const CHIME_REGION = "https://nearest-media-region.l.chime.aws";

const list: Route[] = [
  route("POST", "huddles/channels/:channel/join", async (ctx) => {
    const { region = "" } = await ctx.body.json<{ region?: string }>();
    const data = await callSlack<JoinReply>(
      "rooms.join",
      { channel_id: ctx.params.channel, multidevice: "true", regions: region },
      ctx.creds,
    );
    if (!data.ok) return slackErrorResponse(data, "rooms.join");
    const media = huddleMedia(data.call?.free_willy);
    const roomId = data.call?.call_id ?? data.huddle?.id;
    if (!(media && roomId)) return errorResponse("huddle_media_unavailable", 502);
    return jsonResponse({
      media,
      room: trimRoom({
        ...data.huddle,
        id: roomId,
        thread_root_ts: data.canvas?.root_thread_ts ?? data.huddle?.thread_root_ts,
      }),
    });
  }),

  route("POST", "huddles/channels/:channel/invites/:users", (ctx) =>
    mutate(
      "rooms.notifyMember",
      { channel_id: ctx.params.channel, user_id: ctx.params.users },
      ctx,
    ),
  ),

  route("GET", "huddles/rooms/:room", async (ctx) => {
    const data = await callSlack<{ room?: RawRoom }>(
      "screenhero.rooms.info",
      { room: ctx.params.room },
      ctx.creds,
    );
    if (!data.ok) return slackErrorResponse(data, "screenhero.rooms.info");
    if (!data.room) return errorResponse("room_not_found", 404);
    return jsonResponse({ room: trimRoom(data.room) });
  }),

  route("POST", "huddles/rooms/:room/decline", async (ctx) => {
    const { channelId } = await ctx.body.json<{ channelId: string }>();
    return mutate(
      "rooms.inviteResponse",
      { channel_id: channelId, response: "decline", room_id: ctx.params.room },
      ctx,
    );
  }),

  route("PUT", "huddles/rooms/:room/topic", async (ctx) => {
    const { topic } = await ctx.body.json<{ topic: string }>();
    return mutate("screenhero.rooms.rename", { room: ctx.params.room, room_name: topic }, ctx);
  }),

  route("PUT", "huddles/rooms/:room/captions", (ctx) =>
    mutate("rooms.startTranscription", { call_id: ctx.params.room }, ctx),
  ),

  route("DELETE", "huddles/rooms/:room/captions", (ctx) =>
    mutate("rooms.stopTranscription", { call_id: ctx.params.room }, ctx),
  ),
];

const setup: Setup = (ctx) => {
  ctx.add("http", routes(list));
  ctx.add("http.csp", { "connect-src": [CHIME_SIGNALING, CHIME_REGION] });
  for (const trim of [roomEventTrim, inviteTrim, inviteCancelTrim]) ctx.add("realtime.trim", trim);
};

export default setup;

type JoinReply = {
  call?: { call_id?: string; free_willy?: RawFreeWilly };
  canvas?: { root_thread_ts?: string };
  huddle?: RawRoom;
};
