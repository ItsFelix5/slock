import { type Env, isRecord } from "@slock/core";
import { allows, createEvaluator } from "@slock/plugins/notification-groups/contract";
import { createSenderLog, readNotification } from "@slock/plugins/notifications/contract";
import type { Credentials } from "@slock/plugins/slack/server/api/auth";
import type { ChannelId, DesktopNotificationEvent, Ts } from "@slock/types";
import type { Notice } from "./platform/platform";
import type { Session } from "./session";

type Socket = { send(data: string): void };

export type Gateway = {
  close(socket: Socket): void;
  open(socket: Socket, creds: Credentials): void;
};

const text = (value: unknown) => (typeof value === "string" ? value : undefined);

function notificationEvent(event: Record<string, unknown>): DesktopNotificationEvent {
  return {
    channel: text(event.channel),
    content: text(event.content),
    launchUri: text(event.launchUri),
    msg: text(event.msg),
    subtitle: text(event.subtitle),
    title: text(event.title),
    type: "desktop_notification",
  };
}

// The address that opens a new window, on the linked message if there is one.
export function launchUrl(origin: string, link: string | undefined) {
  return link ? `${origin}/?url=${encodeURIComponent(link)}` : origin;
}

function messageLink(channelId: ChannelId, ts: Ts, threadTs: Ts | undefined) {
  const thread = threadTs ? `&thread_ts=${threadTs}` : "";
  return `slack://channel?id=${channelId}&message=${ts}${thread}`;
}

function createReader(session: Session, env: Env) {
  const senders = createSenderLog();
  const { showText } = session.snapshot;
  let { rules } = session.snapshot;
  let evaluate = createEvaluator(rules);

  return (event: Record<string, unknown>): Notice | undefined => {
    if (event.type === "message")
      senders.record(text(event.channel) ?? "", text(event.ts), text(event.user));
    if (event.type === "dnd_updated") {
      rules = { ...rules, dndUntil: Number(event.snoozed_until) || undefined };
      evaluate = createEvaluator(rules);
    }
    if (event.type !== "desktop_notification") return;
    const found = readNotification(notificationEvent(event), {
      highlightWords: rules.pingwords.map(({ word }) => word),
      isNotifyAll: (id) => rules.notifyAll.includes(id),
      senderOf: senders.senderOf,
    });
    if (!(found && allows(evaluate(found.sample, env.now()), "alert"))) return;
    const { channelId, threadTs, ts } = found;
    return {
      body: showText ? found.body : "",
      title: found.title,
      url: ts ? messageLink(channelId, ts, threadTs) : undefined,
    };
  };
}

// Stands where the page's socket would while no window is open.
export function createListener(deps: {
  env: Env;
  gateway: Gateway;
  notify: (notice: Notice) => void;
}) {
  let socket: Socket | undefined;

  function stop() {
    if (socket) deps.gateway.close(socket);
    socket = undefined;
  }

  function start(session: Session) {
    stop();
    if (!session.snapshot.enabled) return;
    const read = createReader(session, deps.env);
    socket = {
      send: (data) => {
        const event: unknown = JSON.parse(data);
        const notice = isRecord(event) ? read(event) : undefined;
        if (notice) deps.notify(notice);
      },
    };
    deps.gateway.open(socket, session.creds);
  }

  return { start, stop };
}
