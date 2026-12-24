import type { createFocus } from "./store";

declare module "@slock/core/types" {
  interface Points {
    "focus.distraction": { id: string; label: string };
  }
  interface Services {
    focus: ReturnType<typeof createFocus>;
  }
}
