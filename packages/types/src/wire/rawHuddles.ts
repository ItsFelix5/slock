export interface RawRoom {
  canvas_thread_ts?: string;
  channels?: string[];
  created_by?: string;
  date_end?: number;
  date_start?: number;
  has_ended?: boolean;
  id: string;
  last_invite_status_by_user?: Record<string, string>;
  name?: string;
  participant_history?: string[];
  participants?: string[];
  thread_root_ts?: string;
}

export interface HuddleMedia {
  attendeeId: string;
  audioHost: string;
  joinToken: string;
  signalingUrl: string;
}

export type HuddleGatewayEvent =
  | {
      channel_id?: string;
      room: RawRoom;
      type: "sh_room_join" | "sh_room_leave" | "sh_room_update";
      user?: string;
    }
  | {
      call_id?: string;
      channel_id?: string;
      media?: HuddleMedia;
      sender_user_id?: string;
      type: "huddle_invite";
    }
  | { channel_id?: string; type: "huddle_invite_cancel" };
