import type { Setup } from "@slock/core";
import { liveOnly } from "@slock/plugins/messages/client/api/deletedMessages";
import { ActivityRemindItem, MessageRemindItem } from "./views/remindItems";

const setup: Setup = (ctx) => {
  ctx.add(
    "messages.action",
    {
      icon: "clock",
      id: "reminders.remind",
      label: "Remind me",
      menu: liveOnly(MessageRemindItem),
      show: ["menu"],
    },
    { order: 80 },
  );
  ctx.add("activity.menu", ActivityRemindItem, { order: 40 });
};

export default setup;
