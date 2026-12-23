import type { PaneContentOf } from "@slock/plugins/shell/client/api/types";
import type { ChannelId } from "@slock/types";
import type { createHuddles } from "./huddles";

export type HuddlePaneContent = PaneContentOf<"huddle">;

declare module "../../shell/client/api/types" {
  interface PaneContents {
    huddle: { channelId: ChannelId };
  }
}

declare module "@slock/core/types" {
  interface Services {
    huddles: ReturnType<typeof createHuddles>;
  }
}
