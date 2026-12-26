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

// Failed connections before asking Slack whether the sign-in is still good.
export const CHECK_AFTER = 4;

// The address that opens a new window: on the linked message, or where the last one was.
export function launchUrl(origin: string, link: string | undefined, view?: string) {
  return link ? `${origin}/?url=${encodeURIComponent(link)}` : `${origin}${view ?? ""}`;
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
  signedOut: (creds: Credentials) => Promise<boolean>;
}) {
  let socket: Socket | undefined;

  function stop() {
    if (socket) deps.gateway.close(socket);
    socket = undefined;
  }

  // Without this an expired sign-in would only ever look like a quiet day.
  async function check(current: Socket, creds: Credentials) {
    if (!(await deps.signedOut(creds).catch(() => false)) || socket !== current) return;
    stop();
    deps.notify({
      body: "Open Slock to sign in again.",
      title: "Signed out of Slack",
      url: undefined,
    });
  }

  function start(session: Session) {
    stop();
    if (!session.snapshot.enabled) return;
    const read = createReader(session, deps.env);
    let failures = 0;
    const opened: Socket = {
      send: (data) => {
        const event: unknown = JSON.parse(data);
        if (!isRecord(event)) return;
        if (event.type === "_status") {
          failures = event.connected === true ? 0 : failures + 1;
          if (failures > 0 && failures % CHECK_AFTER === 0) void check(opened, session.creds);
          return;
        }
        const notice = read(event);
        if (notice) deps.notify(notice);
      },
    };
    socket = opened;
    deps.gateway.open(opened, session.creds);
  }

  return { start, stop };
}
