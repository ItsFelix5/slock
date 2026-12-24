import { isChannelId, isTs, matchingHighlightWord } from "@slock/slack";
import type { ChannelId, DesktopNotificationEvent, Ts, UserId } from "@slock/types";
import { classifyNotification } from "./classify";

const BODY_LENGTH = 200;

type Known = {
  highlightWords: string[];
  isNotifyAll: (channelId: ChannelId) => boolean;
  senderOf: (channelId: string, ts: string) => UserId | undefined;
};

export function readNotification(payload: DesktopNotificationEvent, known: Known) {
  const uri = payload.launchUri ?? "";
  const link = new URLSearchParams(uri.includes("?") ? uri.slice(uri.indexOf("?") + 1) : "");
  const channelId = payload.channel ?? link.get("id");
  if (!(channelId && isChannelId(channelId))) return;
  const text = payload.content ?? "";
  const ts: Ts | undefined = payload.msg && isTs(payload.msg) ? payload.msg : undefined;
  const threadTs = link.get("thread_ts");
  const kind = classifyNotification(text, link, {
    channelId,
    isNotifyAll: known.isNotifyAll(channelId),
    matchesPingword: !!matchingHighlightWord(text, known.highlightWords),
  });
  return {
    body: text.slice(0, BODY_LENGTH),
    channelId,
    sample: { channelId, kind, text, userId: ts ? known.senderOf(channelId, ts) : undefined },
    threadTs: threadTs && isTs(threadTs) ? threadTs : undefined,
    title: payload.title || payload.subtitle || "New message",
    ts,
  };
}
