import type { Sample } from "@slock/plugins/notification-groups/contract";
import { createLocalPref } from "@slock/plugins/slack/client/api/localPref";
import type {
  Channel,
  ChannelId,
  DesktopNotificationEvent,
  Ts,
  UserId,
  UserPrefs,
} from "@slock/types";
import { createSignal } from "solid-js";
import { readNotification } from "../protocol/incoming";

type Deps = {
  activeView: () => { kind: string; id: string } | null;
  allows: (sample: Sample) => boolean;
  isChannelNotifyAll: (id: ChannelId) => boolean;
  highlightWords: () => string[];
  openChannelMessage: (channelId: ChannelId, ts: Ts, threadTs?: Ts) => void;
  resolveChannel: (id: ChannelId) => Promise<Pick<Channel, "canvasFileId" | "name"> | undefined>;
  senderOf: (channelId: string, ts: string) => UserId | undefined;
  userPrefs: () => UserPrefs | undefined;
};

export function createDesktopNotificationsStore(deps: Deps) {
  const supported = typeof window !== "undefined" && "Notification" in window;
  const [permission, setPermission] = createSignal<NotificationPermission>(
    supported ? Notification.permission : "denied",
  );
  const [override, setNotificationsEnabled] = createLocalPref<boolean | null>(
    "desktop-notifications",
    null,
  );
  const [sound, setSound] = createLocalPref("notification-sound", true);
  const [showText, setShowText] = createLocalPref("notification-show-text", true);
  const enabled = () =>
    supported && (override() ?? deps.userPrefs()?.globalNotifications.desktopPushEnabled ?? false);

  async function requestPermission() {
    if (!supported) return;
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") setNotificationsEnabled(true);
  }

  const canNotify = () =>
    supported &&
    permission() === "granted" &&
    enabled() &&
    !(document.hasFocus() && document.visibilityState === "visible");

  function notify(
    title: string,
    { onClick, ...options }: Omit<NotificationOptions, "silent"> & { onClick: () => void },
  ) {
    if (!canNotify()) return;
    const notification = new Notification(title, { ...options, silent: !sound() });
    notification.onclick = () => {
      window.focus();
      onClick();
      notification.close();
    };
  }

  async function show(payload: DesktopNotificationEvent) {
    if (!canNotify()) return;
    const found = readNotification(payload, {
      highlightWords: deps.highlightWords(),
      isNotifyAll: deps.isChannelNotifyAll,
      senderOf: deps.senderOf,
    });
    if (!found || deps.activeView()?.id === found.channelId) return;
    if (!deps.allows(found.sample)) return;

    const { channelId, threadTs, ts } = found;
    const channel = await deps.resolveChannel(channelId);
    notify(channel?.canvasFileId ? `New comment on ${channel.name}` : found.title, {
      body: showText() ? found.body : undefined,
      icon: payload.avatarImage,
      onClick: () => {
        if (ts) deps.openChannelMessage(channelId, ts, threadTs);
      },
      tag: payload.event_ts ?? channelId,
    });
  }

  return {
    enabled,
    notify,
    permission,
    requestPermission,
    setNotificationsEnabled,
    setShowText,
    setSound,
    show,
    showText,
    sound,
    supported,
  };
}
