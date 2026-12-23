import type { SentVideo, VideoSource } from "./frames";

const CONTENT_SUFFIX = "#content";

export const isScreen = (attendeeId: string) => attendeeId.endsWith(CONTENT_SUFFIX);
export const screenAttendee = (id: string) => `${id}${CONTENT_SUFFIX}`;
export const personAttendee = (id: string) =>
  isScreen(id) ? id.slice(0, -CONTENT_SUFFIX.length) : id;

const RECEIVE_LEVELS = [
  { kbps: 300, maxHeight: 180 },
  { kbps: 600, maxHeight: 360 },
  { kbps: 1500, maxHeight: 720 },
];
const FULL_KBPS = 10_000;
const SMALL_CALL = 3;

export const SCREEN_VIDEO: SentVideo = { framerate: 15, kbps: 2500 };

export const cameraVideo = (otherCameras: number): SentVideo =>
  otherCameras < SMALL_CALL ? { framerate: 30, kbps: 1400 } : { framerate: 15, kbps: 600 };

export const receiveKbps = (pixelHeight: number) =>
  RECEIVE_LEVELS.find(({ maxHeight }) => pixelHeight <= maxHeight)?.kbps ?? FULL_KBPS;

export function wantedSources(
  sources: VideoSource[],
  ownAttendeeId: string,
  limit: number,
): VideoSource[] {
  const best = new Map<string, VideoSource>();
  for (const source of sources) {
    if (personAttendee(source.attendeeId) === ownAttendeeId) continue;
    const known = best.get(source.attendeeId);
    // A reconnecting sender shows up under its old and new group until the old one times out
    const newer = !known || source.groupId > known.groupId;
    const sharper = source.groupId === known?.groupId && source.maxKbps > known.maxKbps;
    if (newer || sharper) best.set(source.attendeeId, source);
  }
  return [...best.values()]
    .sort((a, b) => Number(isScreen(b.attendeeId)) - Number(isScreen(a.attendeeId)))
    .slice(0, limit || undefined);
}

export function isSubscribed(
  wanted: VideoSource[],
  subscribed: VideoSource[],
  available: VideoSource[],
): boolean {
  const streams = new Set(available.map((source) => source.streamId));
  const current = new Map(subscribed.map((source) => [source.groupId, source.streamId]));
  return (
    wanted.length === subscribed.length &&
    wanted.every(({ groupId }) => {
      const streamId = current.get(groupId);
      return streamId !== undefined && streams.has(streamId);
    })
  );
}
