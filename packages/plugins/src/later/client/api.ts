import type { createLaterSlice } from "./store";

export type { SavedTarget } from "./savedItems";

declare module "@slock/core/types" {
  interface Services {
    later: ReturnType<typeof createLaterSlice>;
  }
}
