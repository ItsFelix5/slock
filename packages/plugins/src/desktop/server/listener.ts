import { type Env, isRecord } from "@slock/core";
import { allows, createEvaluator } from "@slock/plugins/notification-groups/contract";
import { createSenderLog, readNotification } from "@slock/plugins/notifications/contract";
import type { Credentials } from "@slock/plugins/slack/server/api/auth";
import type { DesktopNotificationEvent } from "@slock/types";
import type { Notice } from "./notify";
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

function messageUrl(origin: string, domain: string, path: string) {
  return `${origin}/?url=${encodeURIComponent(`web+slock://${domain}/archives/${path}`)}`;
}

function createReader(session: Session, env: Env, origin: string) {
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
    const thread = threadTs ? `?thread_ts=${threadTs}` : "";
    const path = ts ? `${channelId}/p${ts.replace(".", "")}${thread}` : channelId;
    return {
      body: showText ? found.body : "",
      title: found.title,
      url: messageUrl(origin, session.creds.domain, path),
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

  function start(session: Session, origin: string) {
    stop();
    if (!session.snapshot.enabled) return;
    const read = createReader(session, deps.env, origin);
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
