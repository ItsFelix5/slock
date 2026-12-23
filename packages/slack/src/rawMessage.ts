import type { RawMessage, TeamId } from "@slock/types";
import { isTeamId } from "./ids";

const HIDDEN_SUBTYPES = new Set(["tombstone", "thread_hidden"]);

export function isHiddenSubtype(subtype: string | undefined): boolean {
  return !!subtype && HIDDEN_SUBTYPES.has(subtype);
}

// A bot's reply with files keeps subtype bot_message when sent to the channel, only root marks it
export function isBroadcastReply(m: Pick<RawMessage, "root" | "subtype">): boolean {
  return m.subtype === "thread_broadcast" || !!m.root;
}

export function botIconOf(m: Pick<RawMessage, "bot_profile" | "icons">): string | undefined {
  const icon =
    m.icons?.image_72 ??
    m.icons?.image_48 ??
    m.icons?.image_36 ??
    m.bot_profile?.icons?.image_72 ??
    m.bot_profile?.icons?.image_48 ??
    m.bot_profile?.icons?.image_36;
  return icon || undefined;
}

export function botTeamIdOf(m: Pick<RawMessage, "bot_profile">): TeamId | undefined {
  const id = m.bot_profile?.team_id;
  return id && isTeamId(id) ? id : undefined;
}

export const RELAY_BOT_ID = "B0BU242DJHM";

const PERSON_ID = /^[UW][A-Z0-9]+$/;

export function relaySenderOf(m: Pick<RawMessage, "bot_id" | "metadata">): string | undefined {
  if (m.bot_id !== RELAY_BOT_ID) return;
  const user = m.metadata?.event_payload?.user;
  return typeof user === "string" && PERSON_ID.test(user) ? user : undefined;
}

export function isRawMessage(value: object): value is RawMessage {
  return "ts" in value && typeof value.ts === "string";
}

export const HISTORY_PAGE_SIZE = "100";

export const FIRST_HISTORY_PAGE_SIZE = "40";
