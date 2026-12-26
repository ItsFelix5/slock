import { isChannelId, isFileId, isTs, isUserId } from "@slock/slack";
import type { UserId } from "@slock/types";

export type SlackUri = { teamId: string | undefined } & (
  | { href: string; kind: "link" }
  | { kind: "open" | "unsupported" }
  | { kind: "user"; userId: UserId }
);

const WEB = "https://app.slack.com";
const TEAM_RE = /^[A-Z0-9]+$/;

function channelHref(team: string, channelId: string, params: URLSearchParams) {
  const thread = params.get("thread_ts") ?? "";
  const message = params.get("message") ?? thread;
  if (!isTs(message)) return `${WEB}/client/${team}/${channelId}`;
  const query = isTs(thread) && thread !== message ? `?thread_ts=${thread}` : "";
  return `${WEB}/archives/${channelId}/p${message.replace(".", "")}${query}`;
}

// slack:// addresses, turned into the web links the app already knows how to open. Null for the
// ones left to another plugin.
export function parseSlackUri(uri: string): SlackUri | null {
  const url = URL.parse(uri);
  // Sign-in links belong to whoever handles signing in.
  if (url?.protocol !== "slack:" || url.pathname.startsWith("/magic-login/")) return null;
  const params = url.searchParams;
  const teamId = params.get("team") ?? undefined;
  const id = params.get("id") ?? "";
  const team = teamId && TEAM_RE.test(teamId) ? teamId : "T0";
  switch (url.hostname) {
    case "open":
      return { kind: "open", teamId };
    case "app":
      return null;
    case "channel":
      if (isChannelId(id)) return { href: channelHref(team, id, params), kind: "link", teamId };
      break;
    case "user":
      if (isUserId(id)) return { kind: "user", teamId, userId: id };
      break;
    case "file":
    case "share-file":
      if (isFileId(id)) return { href: `${WEB}/files/${team}/${id}`, kind: "link", teamId };
      break;
    default:
  }
  return { kind: "unsupported", teamId };
}
