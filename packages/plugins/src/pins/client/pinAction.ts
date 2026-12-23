import { service } from "@slock/core/solid";
import { simpleAction } from "@slock/plugins/messages/client/api/simpleAction";

export const pinAction = simpleAction({
  icon: "pin",
  id: "pins.pin",
  label: "Pin to channel",
  run: ({ channelId, msg }) => service("pins").togglePinMessage(channelId, msg.ts),
  show: ["menu"],
  state: ({ channelId, msg }) => {
    const pins = service("pins");
    return {
      disabled: pins.isPinPending(channelId, msg.ts),
      label: pins.isMessagePinned(channelId, msg.ts) ? "Unpin from channel" : "Pin to channel",
    };
  },
});
