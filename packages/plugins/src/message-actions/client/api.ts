import type { createActionConfig } from "./config";

declare module "@slock/core/types" {
  interface Services {
    "message-actions": ReturnType<typeof createActionConfig>;
  }
}
