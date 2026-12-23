import type { Setup } from "@slock/core";
import { lazyChunk } from "@slock/core/solid";
import { createSignal, Show } from "solid-js";
import NotificationsMenu, { type SettingsTarget } from "./views/NotificationsMenu";

const NotificationSettings = lazyChunk(() => import("./views/NotificationSettings"));

const setup: Setup = (ctx) => {
  const [target, setTarget] = createSignal<SettingsTarget>();
  ctx.add(
    "messages.channelMenu",
    (props) => <NotificationsMenu {...props} openSettings={setTarget} />,
    { order: 40 },
  );
  ctx.add("shell.overlay", () => (
    <Show keyed when={target()}>
      {(open) => (
        <NotificationSettings
          channelId={open.channelId}
          onClose={() => setTarget(undefined)}
          title={open.title}
        />
      )}
    </Show>
  ));
};

export default setup;
