import { createLocalPref } from "@slock/plugins/slack/client/api/localPref";
import { isChannelId, isTs } from "@slock/slack";
import type {
  Channel,
  ChannelId,
  DesktopNotificationEvent,
  Ts,
  UserId,
  UserPrefs,
} from "@slock/types";
import { createSignal } from "solid-js";
import { classifyNotification } from "./classify";
import type { Sample, Verdict } from "./rules/decide";

type Deps = {
  activeView: () => { kind: string; id: string } | null;
  decide: (sample: Sample) => Verdict;
  isChannelMuted: (id: ChannelId) => boolean;
  isChannelNotifyAll: (id: ChannelId) => boolean;
  isDndActive: () => boolean;
  matchingHighlightWord: (text: string) => string | undefined;
  openChannelMessage: (channelId: ChannelId, ts: Ts, threadTs?: Ts) => void;
  resolveChannel: (id: ChannelId) => Promise<Pick<Channel, "canvasFileId" | "name"> | undefined>;
  senderOf: (channelId: ChannelId, ts: Ts) => UserId | undefined;
  userPrefs: () => UserPrefs | undefined;
};

function parseSlackDeepLink(uri: string | undefined): URLSearchParams {
  return new URLSearchParams(uri?.includes("?") ? uri.slice(uri.indexOf("?") + 1) : "");
}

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
    !deps.isDndActive() &&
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
    const link = parseSlackDeepLink(payload.launchUri);
    const channelId = payload.channel ?? link.get("id");
    if (!(channelId && isChannelId(channelId)) || deps.isChannelMuted(channelId)) return;
    if (deps.activeView()?.id === channelId) return;

    const text = payload.content ?? "";
    const kind = classifyNotification(text, link, {
      channelId,
      isNotifyAll: deps.isChannelNotifyAll(channelId),
      matchesPingword: !!deps.matchingHighlightWord(text),
    });
    const ts = payload.msg;
    const userId = ts && isTs(ts) ? deps.senderOf(channelId, ts) : undefined;
    if (deps.decide({ channelId, kind, text, userId }) !== "show") return;

    const body = text.slice(0, 200);
    const channel = await deps.resolveChannel(channelId);
    const title = channel?.canvasFileId
      ? `New comment on ${channel.name}`
      : payload.title || payload.subtitle || "New message";
    const threadTs = link.get("thread_ts");
    notify(title, {
      body: showText() ? body : undefined,
      icon: payload.avatarImage,
      onClick: () => {
        if (ts && isTs(ts))
          deps.openChannelMessage(channelId, ts, threadTs && isTs(threadTs) ? threadTs : undefined);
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
