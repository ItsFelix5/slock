import { isUserId } from "@slock/slack";
import type { UserId } from "@slock/types";
import { nested, type Reader, read, text, uint } from "../chime/protobuf";

export const PEER_TOPIC = "data-channel";
export const AWARENESS_TOPIC = "awareness-sync-channel";

const STANDARD_REACTION = 2;
const STICKER_FIELD = "stickyEmoji";

const FIELDS = {
  awarenessBroadcast: 11,
  awarenessClose: 13,
  awarenessQuery: 12,
  kick: 18,
  muteRequest: 10,
  reaction: 1,
  sender: 4,
};

export type PeerMessage =
  | { type: "kick"; userId: string }
  | { type: "muteRequest"; attendeeId: string }
  | { type: "reaction"; emoji: string };

export type AwarenessMessage =
  | { type: "close"; roomId: string; userId: UserId }
  | { type: "query"; roomId: string; userId: UserId }
  | { type: "sticker"; emoji: string | undefined; roomId: string; userId: UserId };

const withSender = (attendeeId: string, ...parts: Uint8Array[]) =>
  Uint8Array.from([...parts.flatMap((part) => [...part]), ...text(FIELDS.sender, attendeeId)]);

export const reactionMessage = (attendeeId: string, emoji: string) =>
  withSender(attendeeId, nested(FIELDS.reaction, text(1, emoji), uint(2, STANDARD_REACTION)));

export const muteRequestMessage = (attendeeId: string, targetAttendeeId: string) =>
  withSender(attendeeId, nested(FIELDS.muteRequest, text(1, targetAttendeeId)));

type Self = { roomId: string; userId: UserId };

const identity = ({ roomId, userId }: Self) => [text(1, roomId), text(2, userId)];

export const stickerMessage = (self: Self, sticker: { at: number; emoji: string } | undefined) =>
  nested(
    FIELDS.awarenessBroadcast,
    ...identity(self),
    ...(sticker
      ? [nested(3, text(1, STICKER_FIELD), text(2, sticker.emoji), uint(3, sticker.at))]
      : []),
  );

export const awarenessQuery = (self: Self) => nested(FIELDS.awarenessQuery, ...identity(self));

export const awarenessClose = (self: Self) => nested(FIELDS.awarenessClose, ...identity(self));

export function decodePeerMessage(data: Uint8Array): PeerMessage | undefined {
  const message = read(data);
  const emoji = message.child(FIELDS.reaction)?.text(1);
  if (emoji) return { emoji, type: "reaction" };
  const attendeeId = message.child(FIELDS.muteRequest)?.text(1);
  if (attendeeId) return { attendeeId, type: "muteRequest" };
  const userId = message.child(FIELDS.kick)?.text(1);
  return userId ? { type: "kick", userId } : undefined;
}

function stickerIn(message: Reader): string | undefined {
  const entry = message.all(3).find((field) => field.text(1) === STICKER_FIELD);
  return entry?.text(2) || undefined;
}

export function decodeAwareness(data: Uint8Array): AwarenessMessage | undefined {
  const message = read(data);
  const broadcast = message.child(FIELDS.awarenessBroadcast);
  const query = message.child(FIELDS.awarenessQuery);
  const body = broadcast ?? query ?? message.child(FIELDS.awarenessClose);
  const userId = body?.text(2);
  if (!(body && userId && isUserId(userId))) return;
  const from = { roomId: body.text(1), userId };
  if (broadcast) return { ...from, emoji: stickerIn(broadcast), type: "sticker" };
  return { ...from, type: query ? "query" : "close" };
}
