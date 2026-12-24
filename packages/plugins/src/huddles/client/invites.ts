import { service } from "@slock/core/solid";
import type { ChannelId, HuddleMedia, UserId } from "@slock/types";
import { createSignal } from "solid-js";
import { playSound } from "./call/sounds";

const env = service("env");

const RING_EVERY_MS = 3000;
const RING_FOR_MS = 30_000;

export interface Invite {
  channelId: ChannelId;
  media?: HuddleMedia;
  roomId: string;
  senderId?: UserId;
}

export function createInvites(deps: {
  audible: (invite: Invite) => boolean;
  onRing: (invite: Invite) => void;
}) {
  const [invites, setInvites] = createSignal<Invite[]>([]);
  const ringing = new Map<ChannelId, () => void>();

  function remove(channelId: ChannelId) {
    ringing.get(channelId)?.();
    ringing.delete(channelId);
    setInvites((current) => current.filter((invite) => invite.channelId !== channelId));
  }

  function add(invite: Invite) {
    remove(invite.channelId);
    setInvites((current) => [...current, invite]);
    const ring = () => {
      if (deps.audible(invite)) playSound("ring");
    };
    ring();
    const repeat = env.setInterval(ring, RING_EVERY_MS);
    const expiry = env.setTimeout(() => remove(invite.channelId), RING_FOR_MS);
    ringing.set(invite.channelId, () => {
      env.clearInterval(repeat);
      env.clearTimeout(expiry);
    });
    deps.onRing(invite);
  }

  return {
    add,
    clear: () => {
      for (const { channelId } of invites()) remove(channelId);
    },
    invites,
    remove,
  };
}
