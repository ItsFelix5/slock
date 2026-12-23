import { isRecord } from "@slock/core";
import type { GatewayEvent, RealtimeTrim } from "@slock/plugins/realtime/server/api";
import { trimRoom } from "@slock/plugins/slack/server/api/trim/slackHuddles";
import type { RawRoom } from "@slock/types";
import { huddleMedia } from "./media";

function isRoom(value: unknown): value is RawRoom {
  return isRecord(value) && typeof value.id === "string";
}

function trimRoomEvent(event: GatewayEvent): GatewayEvent | null {
  if (!isRoom(event.room)) return null;
  const room = trimRoom(event.room);
  const huddle = isRecord(event.huddle) ? event.huddle : undefined;
  return {
    channel_id: huddle?.channel_id ?? room.channels?.[0],
    room,
    type: event.type,
    user: event.user,
  };
}

function trimInvite(event: GatewayEvent): GatewayEvent {
  return {
    call_id: event.call_id,
    channel_id: event.channel_id,
    media: isRecord(event.free_willy) ? huddleMedia(event.free_willy) : undefined,
    sender_user_id: event.sender_user_id,
    type: event.type,
  };
}

export const roomEventTrim: RealtimeTrim = {
  trim: trimRoomEvent,
  types: ["sh_room_join", "sh_room_leave", "sh_room_update"],
};

export const inviteTrim: RealtimeTrim = { trim: trimInvite, types: ["huddle_invite"] };

export const inviteCancelTrim: RealtimeTrim = {
  trim: ({ channel_id, type }) => ({ channel_id, type }),
  types: ["huddle_invite_cancel"],
};
