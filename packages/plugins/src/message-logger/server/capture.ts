import type { GatewayEvent, RealtimeEventHook } from "@slock/plugins/realtime/server/api";
import { trimMessage } from "@slock/plugins/slack/server/api/trim/slackMessages";
import { isChannelId, isHiddenSubtype, isRawMessage } from "@slock/slack";
import { keepAssets } from "./files";
import type { LogStore } from "./store";
import { workspaceOf } from "./workspace";

function isTombstoned({ message, subtype }: GatewayEvent): boolean {
  if (subtype !== "message_changed" || !(message && typeof message === "object")) return false;
  return isRawMessage(message) && isHiddenSubtype(message.subtype);
}

export function captureDeleted(store: LogStore): RealtimeEventHook {
  return {
    handle(event, creds) {
      const { channel, previous_message: previous, subtype } = event;
      if (typeof channel !== "string" || !isChannelId(channel)) return;
      if (!(subtype === "message_deleted" || isTombstoned(event))) return;
      if (!(previous && typeof previous === "object" && isRawMessage(previous))) return;
      if (isHiddenSubtype(previous.subtype)) return;
      const message = trimMessage(previous);
      store.saveMessage(workspaceOf(creds), channel, message);
      void keepAssets(message, creds, store);
    },
    types: ["message"],
  };
}
