import type { Huddle, RawRoom, UserId } from "@slock/types";
import { ifPresent, isTs, isUserId, parseUserId } from "../ids";

const NO_THREAD = "0000000000.000000";

function threadTsOf(raw: RawRoom) {
  const ts = [raw.thread_root_ts, raw.canvas_thread_ts].find((id) => id && id !== NO_THREAD);
  return ts && isTs(ts) ? ts : undefined;
}

const userIds = (raw: string[] | undefined): UserId[] => [...new Set(raw?.filter(isUserId))];

export function mapHuddle(raw: RawRoom): Huddle {
  return {
    creatorId: ifPresent(parseUserId, raw.created_by),
    ended: !!raw.has_ended || !!raw.date_end,
    endedAt: raw.date_end ? raw.date_end * 1000 : undefined,
    id: raw.id,
    participantIds: userIds(raw.participants),
    pastParticipantIds: userIds(raw.participant_history),
    ringingIds: Object.entries(raw.last_invite_status_by_user ?? {})
      .filter(([, status]) => status === "pending")
      .map(([id]) => parseUserId(id)),
    startedAt: raw.date_start ? raw.date_start * 1000 : undefined,
    threadTs: threadTsOf(raw),
    topic: raw.name ?? "",
  };
}
