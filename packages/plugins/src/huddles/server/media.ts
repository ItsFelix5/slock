import type { HuddleMedia } from "@slock/types";

export type RawFreeWilly = {
  attendee?: { AttendeeId?: string; JoinToken?: string };
  meeting?: { MediaPlacement?: { AudioHostUrl?: string; SignalingUrl?: string } };
};

export function huddleMedia(raw: RawFreeWilly | undefined): HuddleMedia | undefined {
  const attendeeId = raw?.attendee?.AttendeeId;
  const joinToken = raw?.attendee?.JoinToken;
  const audioHost = raw?.meeting?.MediaPlacement?.AudioHostUrl;
  const signalingUrl = raw?.meeting?.MediaPlacement?.SignalingUrl;
  if (!(attendeeId && joinToken && audioHost && signalingUrl)) return;
  return { attendeeId, audioHost, joinToken, signalingUrl };
}
