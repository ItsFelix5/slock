import { service } from "@slock/core/solid";
import { mapHuddle, replyError } from "@slock/slack";
import { apiDelete, apiGet, apiPost, apiPut } from "@slock/slack/client";
import type { ApiReply, ChannelId, Huddle, HuddleMedia, RawRoom, UserId } from "@slock/types";

const env = service("env");

const REGION_URL = "https://nearest-media-region.l.chime.aws";
const REGION_TIMEOUT_MS = 1500;

export interface JoinedRoom {
  huddle: Huddle;
  media: HuddleMedia;
}

async function succeed<T extends object>(
  request: Promise<ApiReply<T>>,
  fallback: string,
): Promise<T> {
  const reply = await request;
  if (!reply.ok) throw replyError(reply, fallback);
  return reply;
}

// Only used when the join starts a new huddle, Slack picks a random region without it
export async function nearestRegion(): Promise<string> {
  try {
    const response = await env.fetch(REGION_URL, {
      signal: AbortSignal.timeout(REGION_TIMEOUT_MS),
    });
    const { region }: { region: string } = await response.json();
    return region;
  } catch {
    return "";
  }
}

export async function joinRoom(channelId: ChannelId, region: string): Promise<JoinedRoom> {
  const { media, room } = await succeed(
    apiPost<{ media: HuddleMedia; room: RawRoom }>(`/api/huddles/channels/${channelId}/join`, {
      region,
    }),
    "Couldn't join the huddle",
  );
  return { huddle: mapHuddle(room), media };
}

export async function fetchRoom(roomId: string): Promise<Huddle> {
  const { room } = await succeed(
    apiGet<{ room: RawRoom }>(`/api/huddles/rooms/${roomId}`),
    "Couldn't load the huddle",
  );
  return mapHuddle(room);
}

export const inviteToRoom = (channelId: ChannelId, userId: UserId) =>
  succeed(apiPost(`/api/huddles/channels/${channelId}/invites/${userId}`), "Couldn't invite them");

export const declineRoom = (channelId: ChannelId, roomId: string) =>
  succeed(apiPost(`/api/huddles/rooms/${roomId}/decline`, { channelId }), "Couldn't decline");

export const renameRoom = (roomId: string, topic: string) =>
  succeed(apiPut(`/api/huddles/rooms/${roomId}/topic`, { topic }), "Couldn't change the topic");

export const setRoomCaptions = (roomId: string, on: boolean) =>
  succeed(
    on
      ? apiPut(`/api/huddles/rooms/${roomId}/captions`)
      : apiDelete(`/api/huddles/rooms/${roomId}/captions`, undefined, { keepalive: true }),
    "Couldn't change captions",
  );
