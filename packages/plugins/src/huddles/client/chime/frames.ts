import { bytes, concat, flag, nested, type Reader, read, text, uint } from "./protobuf";

const RTC_FRAME = 5;
const PROTOCOL_VERSION = 2;
const HAS_STREAM_UPDATE = 2;
const SERVER_ADAPTS_BANDWIDTH = 3;
const SERVER_ADAPTS_QUALITY = 4;
const RECEIVE_ONLY = 1;
const SEND_AND_RECEIVE = 3;
const AUDIO = 1;
const VIDEO = 2;
const PING = 1;
const PONG = 2;

const TYPES = {
  audioControl: 16,
  audioMetadata: 17,
  audioStatus: 20,
  audioStreams: 18,
  data: 22,
  index: 5,
  join: 1,
  joinAck: 2,
  leave: 9,
  leaveAck: 10,
  pingPong: 19,
  subscribe: 3,
  subscribeAck: 4,
  videoUpdate: 24,
} as const;

export interface VideoSource {
  attendeeId: string;
  externalUserId: string;
  groupId: number;
  maxKbps: number;
  streamId: number;
}

export interface AudioStream {
  attendeeId: string;
  externalUserId: string;
  muted: boolean | undefined;
  streamId: number;
}

export interface AudioLevel {
  muted: boolean | undefined;
  signalStrength: number | undefined;
  streamId: number;
  volume: number | undefined;
}

export interface DataMessage {
  data: Uint8Array;
  senderAttendeeId: string;
  senderExternalId: string;
  topic: string;
}

export interface TurnServer {
  password: string;
  uris: string[];
  username: string;
}

export type ServerFrame =
  | { type: "audioMetadata"; levels: AudioLevel[] }
  | { type: "audioStatus"; status: number }
  | { type: "audioStreams"; streams: AudioStream[] }
  | { type: "data"; messages: DataMessage[] }
  | { type: "error"; status: number }
  | { type: "index"; sources: VideoSource[] }
  | { type: "joinAck"; turn: TurnServer; videoLimit: number }
  | { type: "leaveAck" }
  | { type: "ping"; id: number }
  | { type: "pong"; id: number }
  | { type: "subscribeAck"; sdpAnswer: string };

export interface VideoSubscription {
  attendeeId: string;
  groupId: number;
  kbps: number;
  mid: string;
  priority: number;
}

export interface SentVideo {
  framerate: number;
  kbps: number;
}

function frame(type: number, now: number, ...parts: Uint8Array[]) {
  return concat(Uint8Array.of(RTC_FRAME), uint(1, now), uint(2, type), ...parts);
}

export function joinFrame(now: number, audioSessionId: number) {
  return frame(
    TYPES.join,
    now,
    nested(
      4,
      uint(1, PROTOCOL_VERSION),
      uint(3, HAS_STREAM_UPDATE),
      nested(4, text(1, "slock"), text(5, "Web")),
      uint(6, audioSessionId),
      flag(7, false),
      uint(10, SERVER_ADAPTS_QUALITY),
      uint(11, SERVER_ADAPTS_BANDWIDTH),
      uint(11, SERVER_ADAPTS_QUALITY),
    ),
  );
}

const subscriptionPart = (field: number, subscription: VideoSubscription) =>
  nested(
    field,
    text(1, subscription.mid),
    text(2, subscription.attendeeId),
    uint(4, subscription.priority),
    uint(5, subscription.kbps),
    uint(6, subscription.groupId),
  );

export function subscribeFrame(
  now: number,
  offer: {
    attendeeId: string;
    audioHost: string;
    muted: boolean;
    receiveStreamIds: number[];
    sdp: string;
    subscriptions: VideoSubscription[];
    video: SentVideo | undefined;
  },
) {
  const { video } = offer;
  const audioStream = nested(
    2,
    uint(1, 1),
    uint(2, 15),
    uint(3, 600),
    text(4, "AmazonChimeExpressAudio"),
    uint(6, 1),
    uint(7, 400_000),
    text(8, offer.attendeeId),
    uint(9, AUDIO),
  );
  const videoStream = (sent: SentVideo) =>
    nested(
      2,
      uint(1, 2),
      uint(2, sent.framerate),
      uint(3, sent.kbps),
      text(4, "AmazonChimeExpressVideo"),
      uint(6, 2),
      text(8, offer.attendeeId),
      uint(9, VIDEO),
    );
  return frame(
    TYPES.subscribe,
    now,
    nested(
      6,
      uint(1, video ? SEND_AND_RECEIVE : RECEIVE_ONLY),
      audioStream,
      ...(video ? [videoStream(video)] : []),
      ...offer.receiveStreamIds.map((id) => uint(3, id)),
      text(4, offer.sdp),
      text(5, offer.audioHost),
      flag(6, false),
      flag(7, offer.muted),
      ...offer.subscriptions.map((subscription) => subscriptionPart(9, subscription)),
    ),
  );
}

export const leaveFrame = (now: number) => frame(TYPES.leave, now, nested(11));

export const muteFrame = (now: number, muted: boolean) =>
  frame(TYPES.audioControl, now, nested(17, flag(1, muted)));

export const pingFrame = (now: number, id: number) =>
  frame(TYPES.pingPong, now, nested(20, uint(1, PING), uint(2, id)));

export const pongFrame = (now: number, id: number) =>
  frame(TYPES.pingPong, now, nested(20, uint(1, PONG), uint(2, id)));

export const dataFrame = (now: number, topic: string, data: Uint8Array) =>
  frame(TYPES.data, now, nested(23, nested(1, text(1, topic), bytes(2, data))));

export const videoUpdateFrame = (now: number, subscriptions: VideoSubscription[]) =>
  frame(
    TYPES.videoUpdate,
    now,
    nested(25, ...subscriptions.map((subscription) => subscriptionPart(1, subscription))),
  );

const videoSource = (source: Reader): VideoSource => ({
  attendeeId: source.text(8),
  externalUserId: source.text(10),
  groupId: source.uint(6) ?? 0,
  maxKbps: source.uint(3) ?? 0,
  streamId: source.uint(1) ?? 0,
});

const audioStream = (stream: Reader): AudioStream => ({
  attendeeId: stream.text(2),
  externalUserId: stream.text(4),
  muted: stream.flag(3),
  streamId: stream.uint(1) ?? 0,
});

const audioLevel = (state: Reader): AudioLevel => ({
  muted: state.flag(3),
  signalStrength: state.uint(4),
  streamId: state.uint(1) ?? 0,
  volume: state.uint(2),
});

const dataMessage = (message: Reader): DataMessage => ({
  data: message.bytes(2) ?? new Uint8Array(),
  senderAttendeeId: message.text(4),
  senderExternalId: message.text(6),
  topic: message.text(1),
});

export function decodeFrame(raw: Uint8Array): ServerFrame | undefined {
  const message = read(raw.subarray(1));
  const errorStatus = message.child(3)?.uint(1);
  if (errorStatus) return { status: errorStatus, type: "error" };
  switch (message.uint(2)) {
    case TYPES.joinAck: {
      const ack = message.child(5);
      const turn = ack?.child(1);
      return {
        turn: {
          password: turn?.text(2) ?? "",
          uris: turn?.texts(4) ?? [],
          username: turn?.text(1) ?? "",
        },
        type: "joinAck",
        videoLimit: ack?.uint(2) ?? 0,
      };
    }
    case TYPES.leaveAck:
      return { type: "leaveAck" };
    case TYPES.subscribeAck:
      return { sdpAnswer: message.child(7)?.text(3) ?? "", type: "subscribeAck" };
    case TYPES.index: {
      const sources = message.child(8)?.all(2) ?? [];
      return {
        sources: sources.filter((source) => source.uint(9) === VIDEO).map(videoSource),
        type: "index",
      };
    }
    case TYPES.audioMetadata:
      return {
        levels: message.child(18)?.all(1).map(audioLevel) ?? [],
        type: "audioMetadata",
      };
    case TYPES.audioStreams:
      return { streams: message.child(19)?.all(1).map(audioStream) ?? [], type: "audioStreams" };
    case TYPES.audioStatus:
      return { status: message.child(21)?.uint(1) ?? 0, type: "audioStatus" };
    case TYPES.pingPong: {
      const pingPong = message.child(20);
      return { id: pingPong?.uint(2) ?? 0, type: pingPong?.uint(1) === PING ? "ping" : "pong" };
    }
    case TYPES.data:
      return { messages: message.child(23)?.all(1).map(dataMessage) ?? [], type: "data" };
    default:
      return;
  }
}
