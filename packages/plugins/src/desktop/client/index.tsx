import type { Setup } from "@slock/core";
import { lazyChunk, service } from "@slock/core/solid";
import type { DesktopSettings, DesktopState } from "@slock/plugins/desktop-window/contract";
import { apiPost, apiPut } from "@slock/slack/client";
import { createEffect, Show } from "solid-js";
import type { Snapshot } from "../protocol/wire";

const Section = lazyChunk(() => import("./views/DesktopSection"));

const setup: Setup = (ctx) => {
  const notifications = service("notifications");
  const groups = service("notification-groups");
  const prefs = service("prefs");
  const feedback = service("feedback");
  const desktopWindow = service("desktop-window");
  const state = () => desktopWindow.state();

  const snapshot = (): string | undefined => {
    if (!(state() && prefs.preferencesReady())) return;
    return JSON.stringify({
      // The app shows these itself, so what the browser allows does not come into it.
      enabled: notifications.enabled(),
      rules: groups.rules(),
      showText: notifications.showText(),
    } satisfies Snapshot);
  };
  let latest: string | undefined;
  const send = () => {
    if (!latest) return;
    apiPost("/api/desktop/snapshot", JSON.parse(latest)).catch((error) =>
      console.error("could not reach the desktop app", error),
    );
  };
  createEffect(snapshot, (next) => {
    latest = next;
    send();
  });
  // A restarted app has forgotten everything, and the reconnect is how the page finds out.
  ctx.add("realtime.reconnect", send);

  async function change(next: DesktopSettings) {
    try {
      if (next.background && !notifications.enabled()) notifications.setNotificationsEnabled(true);
      const reply = await apiPut<DesktopState>("/api/desktop/settings", next);
      if (!reply.ok) throw new Error("the app refused the change");
      desktopWindow.changed({ background: reply.background, build: reply.build });
    } catch (error) {
      console.error(error);
      feedback.error("desktop-app", "That didn’t work. Is a system keyring available?");
    }
  }

  ctx.add(
    "notifications.section",
    () => (
      <Show when={state()}>
        {(current) => <Section onChange={(next) => void change(next)} settings={current()} />}
      </Show>
    ),
    { order: 30 },
  );
};

export default setup;
