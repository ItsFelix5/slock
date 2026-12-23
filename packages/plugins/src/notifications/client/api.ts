import type { createRuleStore } from "./rules/ruleStore";
import type { createDesktopNotificationsStore } from "./store";

declare module "@slock/core/types" {
  interface Services {
    "notification-rules": ReturnType<typeof createRuleStore>;
    notifications: ReturnType<typeof createDesktopNotificationsStore>;
  }
}
