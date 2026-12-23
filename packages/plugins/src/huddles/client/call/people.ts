import { isUserId } from "@slock/slack";
import type { UserId } from "@slock/types";
import type { AudioLevel, AudioStream } from "../chime/frames";
import { isScreen } from "../chime/videoPlan";

export interface Person {
  attendeeId: string;
  muted: boolean;
  speaking: boolean;
  userId: UserId;
  weak: boolean;
}

const LOUDEST_DB = -14;
const QUIETEST_DB = -42;
const SPEAKING_VOLUME = 0.2;
const SPEAKING_HOLD_MS = 600;

export const userOfExternalId = (externalId: string): UserId | undefined =>
  externalId.split("-").findLast(isUserId);

const loudness = (volume: number) =>
  Math.min(1, Math.max(0, (-volume - QUIETEST_DB) / (LOUDEST_DB - QUIETEST_DB)));

type Entry = { muted: boolean; spokeAt: number; userId: UserId; weak: boolean };

export function createPeopleTracker(now: () => number) {
  const byAttendee = new Map<string, Entry>();
  let attendeeOfStream = new Map<number, string>();

  const snapshot = (): Person[] =>
    [...byAttendee].map(([attendeeId, { muted, spokeAt, userId, weak }]) => ({
      attendeeId,
      muted,
      speaking: !muted && now() - spokeAt < SPEAKING_HOLD_MS,
      userId,
      weak,
    }));

  return {
    clear() {
      byAttendee.clear();
      attendeeOfStream = new Map();
    },
    levels(levels: AudioLevel[]): Person[] {
      for (const { muted, signalStrength, streamId, volume } of levels) {
        const entry = byAttendee.get(attendeeOfStream.get(streamId) ?? "");
        if (!entry) continue;
        if (muted !== undefined) entry.muted = muted;
        if (signalStrength !== undefined) entry.weak = signalStrength === 0;
        if (volume !== undefined && loudness(volume) > SPEAKING_VOLUME) entry.spokeAt = now();
      }
      return snapshot();
    },
    snapshot,
    streams(streams: AudioStream[]): Person[] {
      for (const { attendeeId, externalUserId, muted, streamId } of streams) {
        const known = attendeeOfStream.get(streamId);
        if (!attendeeId) {
          const entry = byAttendee.get(known ?? "");
          if (muted !== undefined && entry) entry.muted = muted;
          else if (muted === undefined && known) {
            byAttendee.delete(known);
            attendeeOfStream.delete(streamId);
          }
          continue;
        }
        const userId = userOfExternalId(externalUserId);
        if (!userId || isScreen(attendeeId)) continue;
        attendeeOfStream.set(streamId, attendeeId);
        byAttendee.set(attendeeId, {
          muted: muted ?? false,
          spokeAt: byAttendee.get(attendeeId)?.spokeAt ?? 0,
          userId,
          weak: byAttendee.get(attendeeId)?.weak ?? false,
        });
      }
      return snapshot();
    },
  };
}
