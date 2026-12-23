import { service } from "@slock/core/solid";
import { simpleAction } from "@slock/plugins/messages/client/api/simpleAction";

export const saveAction = simpleAction({
  icon: "bookmark",
  id: "later.save",
  label: "Save for later",
  run: ({ channelId, msg }) => service("later").toggleSaveForLater(channelId, msg.ts),
  show: ["bar"],
  state: ({ channelId, msg }) => {
    const later = service("later");
    const saved = later.isSavedForLater(channelId, msg.ts);
    return {
      active: saved,
      disabled: later.laterLoading() || later.isSaveForLaterPending(channelId, msg.ts),
      icon: saved ? "bookmark-filled" : "bookmark",
      label: saved ? "Remove from Later" : "Save for later",
    };
  },
});
