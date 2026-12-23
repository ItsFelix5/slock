import { simpleAction } from "@slock/plugins/messages/client/api/simpleAction";
import { messageId, openDebug } from "./entities";

export const messageDebugAction = simpleAction({
  deleted: true,
  icon: "bug",
  id: "debug.message",
  label: "Show debug info",
  run: ({ channelId, msg }) => openDebug("message", messageId(channelId, msg.ts)),
  show: ["menu"],
});
