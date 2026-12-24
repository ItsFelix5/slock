import type { Setup } from "@slock/core";
import { lazyChunk, service } from "@slock/core/solid";
import { apiGet, apiPost, apiPut } from "@slock/slack/client";
import { createEffect, createSignal, Show } from "solid-js";
import type { DesktopSettings, Snapshot } from "../protocol/wire";
import { offerSwitch, showHandler } from "./show";

const Section = lazyChunk(() => import("./views/DesktopSection"));
const RETRY_MS = 1000;

const setup: Setup = (ctx) => {
  const notifications = service("notifications");
  const groups = service("notification-groups");
  const prefs = service("prefs");
  const feedback = service("feedback");
  // Stays undefined unless this page is served by the app's own server.
  const [settings, setSettings] = createSignal<DesktopSettings>();

  const snapshot = (): string | undefined => {
    if (!(settings() && prefs.preferencesReady())) return;
    return JSON.stringify({
      enabled: notifications.enabled() && notifications.permission() === "granted",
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
  const env = ctx.get("env");
  ctx.add("realtime.handler", {
    run: showHandler({
      focus: () => window.focus(),
      hasFocus: () => document.hasFocus(),
      later: (run, ms) => env.setTimeout(run, ms),
      offerSwitch,
      open: service("message-links").openLink,
    }),
    types: ["desktop_show"],
  });

  // The app only knows about this window once it reconnects, so after a restart it must not wait
  // out the usual back-off, or a second window gets opened beside this one.
  const realtime = service("realtime");
  createEffect(
    () => !!settings() && realtime.connectionState() !== "connected",
    (lost) => {
      if (!lost) return;
      const timer = env.setInterval(() => {
        if (!realtime.send({ type: "ping" })) realtime.retryConnection();
      }, RETRY_MS);
      return () => env.clearInterval(timer);
    },
  );

  // A restarted app has forgotten everything, and the reconnect is how the page finds out.
  ctx.add("realtime.reconnect", send);

  apiGet<DesktopSettings>("/api/desktop").then(
    (reply) => {
      if (reply.ok) setSettings({ autostart: reply.autostart, staySignedIn: reply.staySignedIn });
    },
    () => {},
  );

  async function change(next: Partial<DesktopSettings>) {
    try {
      const reply = await apiPut<DesktopSettings>("/api/desktop/settings", next);
      if (!reply.ok) throw new Error("the app refused the change");
      setSettings({ autostart: reply.autostart, staySignedIn: reply.staySignedIn });
    } catch (error) {
      console.error(error);
      feedback.error("desktop-app", "That didn't work. Is a system keyring available?");
    }
  }

  ctx.add(
    "notifications.section",
    () => (
      <Show when={settings()}>
        {(current) => <Section onChange={(next) => void change(next)} settings={current()} />}
      </Show>
    ),
    { order: 30 },
  );
};

export default setup;
