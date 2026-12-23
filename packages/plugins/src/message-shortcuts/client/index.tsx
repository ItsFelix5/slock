import type { Setup } from "@slock/core";
import { liveOnly } from "@slock/plugins/messages/client/api/deletedMessages";
import ShortcutsMenu from "./views/ShortcutsMenu";

const setup: Setup = (ctx) => {
  ctx.add(
    "messages.action",
    {
      icon: "apps",
      id: "message-shortcuts.menu",
      label: "Message shortcuts",
      menu: liveOnly(ShortcutsMenu),
      show: ["menu"],
    },
    { order: 130 },
  );
};

export default setup;
