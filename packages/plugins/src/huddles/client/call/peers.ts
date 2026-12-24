import { service } from "@slock/core/solid";
import type { UserId } from "@slock/types";
import { createSignal } from "solid-js";
import type { DataMessage } from "../chime/frames";
import {
  AWARENESS_TOPIC,
  awarenessClose,
  awarenessQuery,
  decodeAwareness,
  decodePeerMessage,
  muteRequestMessage,
  PEER_TOPIC,
  reactionMessage,
  stickerMessage,
} from "./peerMessages";
import { userOfExternalId } from "./people";

const env = service("env");

const BROADCAST_MS = 30_000;
const STICKER_TTL_MS = 60_000;
const REACTION_MS = 5000;
const QUERY_ANSWER_GAP_MS = 500;

type Self = { attendeeId: string; roomId: string; userId: UserId };
type Sticker = { emoji: string; seenAt: number };

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}

export function createPeers(deps: {
  onKicked: () => void;
  onMuteRequest: (by: UserId) => void;
  send: (topic: string, data: Uint8Array) => void;
}) {
  const [stickers, setStickers] = createSignal<Record<string, Sticker>>({});
  const [reactions, setReactions] = createSignal<Record<string, string>>({});
  const reactionTimers = new Map<string, ReturnType<typeof env.setTimeout>>();
  let self: Self | undefined;
  let mine: { at: number; emoji: string } | undefined;
  let heartbeat: ReturnType<typeof env.setInterval> | undefined;
  let lastAnswerAt = Number.NEGATIVE_INFINITY;

  function broadcast() {
    if (self) deps.send(AWARENESS_TOPIC, stickerMessage(self, mine));
  }

  function answerQuery() {
    if (env.now() - lastAnswerAt < QUERY_ANSWER_GAP_MS) return;
    lastAnswerAt = env.now();
    broadcast();
  }

  function beat() {
    broadcast();
    const oldest = env.now() - STICKER_TTL_MS;
    setStickers((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([id, { seenAt }]) => id === self?.attendeeId || seenAt > oldest,
        ),
      ),
    );
  }

  function showSticker(attendeeId: string, emoji: string | undefined) {
    setStickers((current) =>
      emoji
        ? { ...current, [attendeeId]: { emoji, seenAt: env.now() } }
        : without(current, attendeeId),
    );
  }

  function showReaction(attendeeId: string, emoji: string) {
    setReactions((current) => ({ ...current, [attendeeId]: emoji }));
    env.clearTimeout(reactionTimers.get(attendeeId));
    reactionTimers.set(
      attendeeId,
      env.setTimeout(() => setReactions((current) => without(current, attendeeId)), REACTION_MS),
    );
  }

  function onAwareness(message: DataMessage, sender: UserId) {
    const awareness = decodeAwareness(message.data);
    if (awareness?.roomId !== self?.roomId || awareness?.userId !== sender) return;
    if (awareness.type === "query") answerQuery();
    else
      showSticker(
        message.senderAttendeeId,
        awareness.type === "sticker" ? awareness.emoji : undefined,
      );
  }

  function onPeerMessage(message: DataMessage, sender: UserId) {
    const peerMessage = decodePeerMessage(message.data);
    if (peerMessage?.type === "reaction") showReaction(message.senderAttendeeId, peerMessage.emoji);
    if (peerMessage?.type === "muteRequest" && peerMessage.attendeeId === self?.attendeeId)
      deps.onMuteRequest(sender);
    if (peerMessage?.type === "kick" && peerMessage.userId === self?.userId) deps.onKicked();
  }

  return {
    react(emoji: string) {
      if (!self) return;
      deps.send(PEER_TOPIC, reactionMessage(self.attendeeId, emoji));
      showReaction(self.attendeeId, emoji);
    },
    reactionOf: (attendeeId: string) => reactions()[attendeeId],
    receive(message: DataMessage) {
      const sender = userOfExternalId(message.senderExternalId);
      if (!sender || message.senderAttendeeId === self?.attendeeId) return;
      if (message.topic === AWARENESS_TOPIC) onAwareness(message, sender);
      if (message.topic === PEER_TOPIC) onPeerMessage(message, sender);
    },
    requestMute(attendeeId: string) {
      if (self) deps.send(PEER_TOPIC, muteRequestMessage(self.attendeeId, attendeeId));
    },
    setSticker(emoji: string | undefined) {
      if (!self) return;
      mine = emoji ? { at: env.now(), emoji } : undefined;
      showSticker(self.attendeeId, emoji);
      broadcast();
    },
    start(next: Self) {
      self = next;
      deps.send(AWARENESS_TOPIC, awarenessQuery(next));
      broadcast();
      env.clearInterval(heartbeat);
      heartbeat = env.setInterval(beat, BROADCAST_MS);
    },
    stickerOf: (attendeeId: string) => stickers()[attendeeId]?.emoji,
    stop() {
      if (self) deps.send(AWARENESS_TOPIC, awarenessClose(self));
      env.clearInterval(heartbeat);
      for (const timer of reactionTimers.values()) env.clearTimeout(timer);
      reactionTimers.clear();
      self = undefined;
      mine = undefined;
      setStickers({});
      setReactions({});
    },
  };
}
