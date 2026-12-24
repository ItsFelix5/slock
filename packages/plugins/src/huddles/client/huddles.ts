import { errorMessage } from "@slock/core";
import { service } from "@slock/core/solid";
import { ifPresent, mapHuddle, parseChannelId, parseUserId } from "@slock/slack";
import type { ChannelId, Huddle, HuddleGatewayEvent, UserId } from "@slock/types";
import { createCall } from "./call";
import { playSound, type Sound } from "./call/sounds";
import { createInvites, type Invite } from "./invites";
import { createPreferences } from "./preferences";
import { declineRoom, fetchRoom, inviteToRoom, renameRoom } from "./requests";
import { createRooms } from "./rooms";

export const FEEDBACK_KEY = "huddle";

const conversations = service("conversations");
const feedback = service("feedback");
const groups = service("notification-groups");
const messageLinks = service("message-links");
const notifications = service("notifications");
const panes = service("shell.panes");
const users = service("users");

const nameOf = (userId: UserId | undefined) =>
  (userId && users.userById(userId)?.name) || "Someone";

export function createHuddles(settings: {
  joinMuted: () => boolean;
  ring: () => boolean;
  sounds: () => boolean;
}) {
  const problem = (message: string) => feedback.error(FEEDBACK_KEY, message);
  const notice = (message: string) => feedback.flash(FEEDBACK_KEY, message);
  const sound = (name: Sound) => {
    if (settings.sounds()) playSound(name);
  };
  const preferences = createPreferences();
  const rooms = createRooms();
  const call = createCall({
    onChange: sound,
    onMutedBy: (userId) => notice(`${nameOf(userId)} muted you`),
    onNotice: notice,
    onProblem: problem,
    preferences,
    selfId: users.currentUserId,
  });
  const invites = createInvites({
    audible: ({ channelId, senderId }) =>
      settings.ring() &&
      !call.active() &&
      groups.allows("alert", { channelId, kind: "huddle", text: "", userId: senderId }),
    onRing: ({ channelId, roomId, senderId }) =>
      notifications.notify(`${nameOf(senderId)} invites you to a huddle`, {
        onClick: () => openPane(channelId),
        tag: roomId,
      }),
  });

  const attempt = (task: Promise<unknown>) => task.catch((error) => problem(errorMessage(error)));

  const attemptRefresh = (channelId: ChannelId, roomId: string) =>
    fetchRoom(roomId)
      .then((huddle) => rooms.update(channelId, huddle))
      .catch((error) => console.warn("huddle lookup failed", error));

  const openPane = (channelId: ChannelId) => panes.openInNewPane({ channelId, kind: "huddle" });

  async function inviteOptions({ media, roomId }: Invite) {
    return media && { huddle: await fetchRoom(roomId), media };
  }

  const joinsMuted = (channelId: ChannelId) =>
    conversations.kindOf(channelId) === "channel" && settings.joinMuted();

  function startCall(channelId: ChannelId, options: { camera?: boolean; muted?: boolean }) {
    const invite = invites.invites().find((ringing) => ringing.channelId === channelId);
    invites.remove(channelId);
    return call.join(channelId, {
      camera: options.camera,
      invite: invite && (() => inviteOptions(invite)),
      muted: options.muted ?? joinsMuted(channelId),
    });
  }

  function enter(channelId: ChannelId, options: { camera?: boolean; muted?: boolean } = {}) {
    const joining =
      call.active()?.channelId === channelId ? undefined : startCall(channelId, options);
    openPane(channelId);
    return joining;
  }

  function leave() {
    const left = call.active()?.channelId;
    call.leave();
    const pane = panes
      .currentPanes()
      .find(({ content }) => content?.kind === "huddle" && content.channelId === left);
    if (pane) panes.closePane(pane.id);
  }

  function onRoomEvent(event: Extract<HuddleGatewayEvent, { room: unknown }>) {
    const channelId = ifPresent(parseChannelId, event.channel_id);
    if (!channelId) return;
    const huddle = mapHuddle(event.room);
    rooms.update(channelId, huddle);
    const mine = event.user === users.currentUserId();
    if (huddle.ended || (mine && event.type === "sh_room_join")) invites.remove(channelId);
    if (mine || call.active()?.channelId !== channelId) return;
    if (event.type === "sh_room_join") sound("joined");
    if (event.type === "sh_room_leave") sound("left");
  }

  function onInvite(event: Extract<HuddleGatewayEvent, { type: "huddle_invite" }>) {
    const channelId = ifPresent(parseChannelId, event.channel_id);
    if (!(channelId && event.call_id) || call.active()?.channelId === channelId) return;
    invites.add({
      channelId,
      media: event.media,
      roomId: event.call_id,
      senderId: ifPresent(parseUserId, event.sender_user_id),
    });
  }

  return {
    call,
    decline({ channelId, roomId }: Invite) {
      invites.remove(channelId);
      return attempt(declineRoom(channelId, roomId));
    },
    dispose() {
      call.leave();
      invites.clear();
    },
    enter,
    invite: (channelId: ChannelId, userId: UserId) =>
      attempt(inviteToRoom(channelId, userId).then(() => notice(`Invited ${nameOf(userId)}`))),
    invites,
    leave,
    onGatewayEvent(event: HuddleGatewayEvent) {
      if (event.type === "huddle_invite") return onInvite(event);
      if (event.type !== "huddle_invite_cancel") return onRoomEvent(event);
      const channelId = ifPresent(parseChannelId, event.channel_id);
      if (channelId) invites.remove(channelId);
    },
    openPane,
    openThread(channelId: ChannelId) {
      const threadTs = rooms.in(channelId)?.threadTs ?? call.active()?.joined?.huddle.threadTs;
      if (threadTs) messageLinks.openThread(channelId, threadTs);
    },
    preferences,
    problem,
    async refresh() {
      await Promise.all(
        rooms.channels().map(async (channelId) => {
          const known = rooms.in(channelId);
          if (known) await attemptRefresh(channelId, known.id);
        }),
      );
    },
    // Cached history can still show a huddle that ended while slock was closed
    async noticeRoom(channelId: ChannelId, huddle: Huddle) {
      if (huddle.ended || rooms.isKnown(huddle)) return;
      rooms.update(channelId, { ...huddle, participantIds: [] });
      await attemptRefresh(channelId, huddle.id);
    },
    rename: (roomId: string, topic: string) => attempt(renameRoom(roomId, topic)),
    rooms,
  };
}
