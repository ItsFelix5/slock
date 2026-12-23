import type { SentVideo, TurnServer, VideoSource } from "./frames";
import { asUnifiedPlan, videoSections, withoutReflexiveCandidates } from "./sdp";

export interface Subscription {
  mid: string;
  source: VideoSource;
}

export interface Offer {
  receiveStreamIds: number[];
  sdp: string;
  subscriptions: Subscription[];
}

function firstRelayCandidate(connection: RTCPeerConnection): Promise<void> {
  return new Promise((resolve, reject) => {
    connection.addEventListener("icecandidate", ({ candidate }) => {
      if (candidate?.candidate) resolve();
    });
    connection.addEventListener("icegatheringstatechange", () => {
      if (connection.iceGatheringState === "complete")
        reject(new Error("This network blocks huddle audio"));
    });
  });
}

function firstConnection(connection: RTCPeerConnection): Promise<void> {
  return new Promise((resolve, reject) => {
    connection.addEventListener("connectionstatechange", () => {
      if (connection.connectionState === "connected") resolve();
      if (["closed", "failed"].includes(connection.connectionState))
        reject(new Error("huddle media connection failed"));
    });
  });
}

export function createPeer(
  turn: TurnServer,
  handlers: {
    onAudio(stream: MediaStream): void;
    onFailed(): void;
    onVideo(groupId: number, stream: MediaStream): void;
  },
) {
  const connection = new RTCPeerConnection({
    bundlePolicy: "max-bundle",
    iceServers: [{ credential: turn.password, urls: turn.uris, username: turn.username }],
    iceTransportPolicy: "relay",
  });
  const microphone = connection.addTransceiver("audio", {
    direction: "sendrecv",
    streams: [new MediaStream()],
  });
  const camera = connection.addTransceiver("video", {
    direction: "inactive",
    streams: [new MediaStream()],
  });
  const receivers = new Map<number, RTCRtpTransceiver>();
  const gathered = firstRelayCandidate(connection);
  const connected = firstConnection(connection);
  gathered.catch(() => {});
  connected.catch(() => {});

  connection.addEventListener("track", ({ track, transceiver }) => {
    const stream = new MediaStream([track]);
    if (transceiver === microphone) return handlers.onAudio(stream);
    for (const [groupId, receiver] of receivers)
      if (receiver === transceiver) handlers.onVideo(groupId, stream);
  });
  connection.addEventListener("connectionstatechange", () => {
    if (connection.connectionState === "failed") handlers.onFailed();
  });

  function syncReceivers(wanted: VideoSource[]) {
    const groups = new Set(wanted.map((source) => source.groupId));
    for (const [groupId, receiver] of receivers) {
      if (groups.has(groupId)) continue;
      receiver.stop();
      receivers.delete(groupId);
    }
    for (const groupId of groups) {
      if (receivers.has(groupId)) continue;
      receivers.set(
        groupId,
        connection.addTransceiver("video", {
          direction: "recvonly",
          streams: [new MediaStream()],
        }),
      );
    }
  }

  function offerFor(wanted: VideoSource[], sdp: string): Offer {
    const subscriptions = wanted.flatMap((source) => {
      const mid = receivers.get(source.groupId)?.mid;
      return mid ? [{ mid, source }] : [];
    });
    const streamIds = new Map(subscriptions.map(({ mid, source }) => [mid, source.streamId]));
    return {
      // Chime matches this list to the SDP's video sections by position, 0 for ones that only send
      receiveStreamIds: videoSections(sdp).map(({ mid, receives }) =>
        receives ? (streamIds.get(mid) ?? 0) : 0,
      ),
      sdp: asUnifiedPlan(sdp),
      subscriptions,
    };
  }

  async function limitCamera({ framerate, kbps }: SentVideo) {
    const parameters = camera.sender.getParameters();
    for (const encoding of parameters.encodings ?? []) {
      encoding.maxBitrate = kbps * 1000;
      encoding.maxFramerate = framerate;
    }
    await camera.sender.setParameters(parameters);
  }

  return {
    close: () => connection.close(),
    connected,
    limitCamera,
    async negotiate(
      wanted: VideoSource[],
      subscribe: (offer: Offer) => Promise<string>,
    ): Promise<Subscription[]> {
      syncReceivers(wanted);
      await connection.setLocalDescription(await connection.createOffer());
      await gathered;
      const offer = offerFor(wanted, connection.localDescription?.sdp ?? "");
      const answer = await subscribe(offer);
      await connection.setRemoteDescription({
        sdp: withoutReflexiveCandidates(answer),
        type: "answer",
      });
      return offer.subscriptions;
    },
    async setCamera(track: MediaStreamTrack | null) {
      camera.direction = track ? "sendrecv" : "inactive";
      await camera.sender.replaceTrack(track);
    },
    setJitterTarget(ms: number | null) {
      microphone.receiver.jitterBufferTarget = ms;
    },
    setMicrophone: (track: MediaStreamTrack) => microphone.sender.replaceTrack(track),
    stats: () => connection.getStats(),
  };
}

export type Peer = ReturnType<typeof createPeer>;
