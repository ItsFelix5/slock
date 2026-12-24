import { backoff, createQueue } from "@slock/core";
import { service } from "@slock/core/solid";
import type { HuddleMedia } from "@slock/types";
import { type Ending, endingForClose, endingForStatus, isHealthyStatus } from "./endings";
import {
  dataFrame,
  joinFrame,
  leaveFrame,
  muteFrame,
  type SentVideo,
  type ServerFrame,
  subscribeFrame,
  type VideoSource,
  type VideoSubscription,
  videoUpdateFrame,
} from "./frames";
import { watchLink } from "./health";
import { createPeer, type Peer, type Subscription } from "./peer";
import { openSignaling, type Signaling } from "./signaling";
import type { Quality } from "./stats";
import { isScreen, isSubscribed, receiveKbps, wantedSources } from "./videoPlan";

const env = service("env");

const GIVE_UP_MS = 60_000;
const MEDIA_TIMEOUT_MS = 15_000;
const VIEW_ONLY_STATUS = 206;
const RETRY = { base: 500, max: 8000 };

export interface RemoteVideo {
  attendeeId: string;
  externalUserId: string;
  stream: MediaStream;
}

export interface SessionHandlers {
  onAudio?(stream: MediaStream): void;
  onEnded(ending: Ending): void;
  onFrame?(frame: ServerFrame): void;
  onQuality?(quality: Quality): void;
  onStatus(status: "connected" | "reconnecting"): void;
  onVideos?(videos: RemoteVideo[]): void;
}

const pause = (ms: number) => new Promise<void>((resolve) => env.setTimeout(resolve, ms));

function within<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = env.setTimeout(() => reject(new Error("huddle connection timed out")), ms);
    task.then(resolve, reject).finally(() => env.clearTimeout(timer));
  });
}

export function createSession(
  media: HuddleMedia,
  start: {
    audio: MediaStreamTrack;
    muted: boolean;
    video?: SentVideo & { track: MediaStreamTrack };
  },
  handlers: SessionHandlers,
) {
  const negotiations = createQueue(1);
  const audioSessionId = Math.floor(env.random() * 2 ** 32);
  const streams = new Map<number, MediaStream>();
  const heights = new Map<string, number>();
  let { audio, muted, video } = start;
  let signaling: Signaling | undefined;
  let peer: Peer | undefined;
  let stopWatching: (() => void) | undefined;
  let sources: VideoSource[] = [];
  let subscriptions: Subscription[] = [];
  let videoLimit = 0;
  let live = false;
  let over = false;

  const toWire = ({ mid, source }: Subscription): VideoSubscription => ({
    attendeeId: source.attendeeId,
    groupId: source.groupId,
    kbps: receiveKbps(heights.get(source.attendeeId) ?? 0),
    mid,
    priority: isScreen(source.attendeeId) ? 2 : 1,
  });

  const wanted = () =>
    handlers.onVideos ? wantedSources(sources, media.attendeeId, videoLimit) : [];

  function publishVideos() {
    handlers.onVideos?.(
      subscriptions.flatMap(({ source }) => {
        const stream = streams.get(source.groupId);
        return stream
          ? [{ attendeeId: source.attendeeId, externalUserId: source.externalUserId, stream }]
          : [];
      }),
    );
  }

  function negotiate(force: boolean) {
    const link = signaling;
    const current = peer;
    if (!(link && current)) return Promise.resolve();
    return negotiations.run(async () => {
      const targets = wanted();
      const subscribed = subscriptions.map(({ source }) => source);
      if (peer !== current || (!force && isSubscribed(targets, subscribed, sources))) return;
      subscriptions = await current.negotiate(targets, async (offer) => {
        const ack = link.reply("subscribeAck");
        link.send(
          subscribeFrame(env.now(), {
            attendeeId: media.attendeeId,
            audioHost: media.audioHost,
            muted,
            receiveStreamIds: offer.receiveStreamIds,
            sdp: offer.sdp,
            subscriptions: offer.subscriptions.map(toWire),
            video,
          }),
        );
        return (await ack).sdpAnswer;
      });
      const groups = new Set(subscriptions.map(({ source }) => source.groupId));
      for (const groupId of streams.keys()) if (!groups.has(groupId)) streams.delete(groupId);
      if (video) await current.limitCamera(video);
      publishVideos();
    });
  }

  function renegotiate(force: boolean) {
    const current = peer;
    return negotiate(force).catch((error) => {
      if (peer !== current || over) return;
      console.error("huddle negotiation failed", error);
      drop();
    });
  }

  function disconnect() {
    live = false;
    stopWatching?.();
    signaling?.close();
    peer?.close();
    stopWatching = undefined;
    signaling = undefined;
    peer = undefined;
    subscriptions = [];
    streams.clear();
  }

  function end(ending: Ending) {
    if (over) return;
    over = true;
    window.removeEventListener("online", drop);
    disconnect();
    handlers.onEnded(ending);
  }

  function drop() {
    if (over || !live) return;
    disconnect();
    publishVideos();
    handlers.onStatus("reconnecting");
    void connect();
  }

  function onStatusCode(status: number) {
    if (isHealthyStatus(status) || status === VIEW_ONLY_STATUS) return;
    const ending = endingForStatus(status);
    if (ending) end(ending);
    else drop();
  }

  function onFrame(frame: ServerFrame) {
    if (frame.type === "audioStatus" || frame.type === "error") return onStatusCode(frame.status);
    if (frame.type === "index") {
      ({ sources } = frame);
      if (live) void renegotiate(false);
    }
    handlers.onFrame?.(frame);
  }

  async function connectOnce() {
    const link = openSignaling(media, {
      onClose: (code) => {
        const ending = endingForClose(code);
        if (signaling !== link) return;
        if (ending) end(ending);
        else drop();
      },
      onFrame: (frame) => {
        if (signaling === link) onFrame(frame);
      },
    });
    signaling = link;
    await link.opened;
    const ready = Promise.all([link.reply("joinAck"), link.reply("index")]);
    link.send(joinFrame(env.now(), audioSessionId));
    const [ack] = await ready;
    ({ videoLimit } = ack);
    const current = createPeer(ack.turn, {
      onAudio: (stream) => handlers.onAudio?.(stream),
      onFailed: () => {
        if (peer === current) drop();
      },
      onVideo: (groupId, stream) => {
        streams.set(groupId, stream);
        if (peer === current) publishVideos();
      },
    });
    peer = current;
    await current.setMicrophone(audio);
    if (video) await current.setCamera(video.track);
    await negotiate(true);
    await within(current.connected, MEDIA_TIMEOUT_MS);
    stopWatching = watchLink(current, {
      onQuality: (quality) => handlers.onQuality?.(quality),
      onStalled: () => {
        if (peer === current) drop();
      },
    });
  }

  async function connect() {
    const deadline = env.now() + GIVE_UP_MS;
    for (let attempt = 0; !over; attempt++) {
      try {
        await connectOnce();
        live = true;
        handlers.onStatus("connected");
        void renegotiate(false);
        return;
      } catch (error) {
        if (over) return;
        console.warn("huddle connection attempt failed", error);
        disconnect();
        if (env.now() > deadline) return end("dropped");
        await pause(backoff(attempt, RETRY));
      }
    }
  }

  window.addEventListener("online", drop);

  return {
    connect,
    leave() {
      const link = signaling;
      signaling = undefined;
      link?.leave(leaveFrame(env.now()));
      end("left");
    },
    sendData: (topic: string, data: Uint8Array) =>
      signaling?.send(dataFrame(env.now(), topic, data)),
    setHeight(attendeeId: string, pixels: number) {
      const before = receiveKbps(heights.get(attendeeId) ?? 0);
      heights.set(attendeeId, pixels);
      const changed = subscriptions.filter(({ source }) => source.attendeeId === attendeeId);
      if (receiveKbps(pixels) !== before && changed.length > 0)
        signaling?.send(videoUpdateFrame(env.now(), changed.map(toWire)));
    },
    async setMicrophone(track: MediaStreamTrack) {
      audio = track;
      await peer?.setMicrophone(track);
    },
    setMuted(next: boolean) {
      muted = next;
      signaling?.send(muteFrame(env.now(), next));
    },
    async setVideo(next: (SentVideo & { track: MediaStreamTrack }) | undefined) {
      video = next;
      await peer?.setCamera(next?.track ?? null);
      await renegotiate(true);
    },
  };
}

export type Session = ReturnType<typeof createSession>;
