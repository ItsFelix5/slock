import type { RawRoom } from "@slock/types";

export function trimRoom(room: RawRoom): RawRoom {
  return {
    canvas_thread_ts: room.canvas_thread_ts,
    channels: room.channels,
    created_by: room.created_by,
    date_end: room.date_end,
    date_start: room.date_start,
    has_ended: room.has_ended,
    id: room.id,
    last_invite_status_by_user: room.last_invite_status_by_user,
    name: room.name,
    participant_history: room.participant_history,
    participants: room.participants,
    thread_root_ts: room.thread_root_ts,
  };
}
