import type { createNotificationGroups } from "./store";

export type { Sample } from "../protocol/groups";
export { isLevel, type Level } from "../protocol/levels";
export { LEVEL_LABELS, LEVEL_OPTIONS, LEVEL_SELECT_OPTIONS } from "./levelText";

declare module "@slock/core/types" {
  interface Services {
    "notification-groups": ReturnType<typeof createNotificationGroups>;
  }
}
