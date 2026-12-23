import type { UserId } from "@slock/types";
import type { RemoteVideo } from "../chime/session";
import { isScreen, personAttendee } from "../chime/videoPlan";
import { userOfExternalId } from "./people";

export interface CallVideo {
  attendeeId: string;
  local: boolean;
  screen: boolean;
  stream: MediaStream;
  userId: UserId;
}

export function remoteVideo({ attendeeId, externalUserId, stream }: RemoteVideo): CallVideo[] {
  const userId = userOfExternalId(externalUserId);
  if (!userId) return [];
  return [
    {
      attendeeId: personAttendee(attendeeId),
      local: false,
      screen: isScreen(attendeeId),
      stream,
      userId,
    },
  ];
}
