import type { Setup } from "@slock/core";
import { lazyChunk, service } from "@slock/core/solid";
import { apiGet, apiPost, apiPut } from "@slock/slack/client";
import { createEffect, createSignal, Show } from "solid-js";
import type { DesktopSettings, DesktopState, Snapshot } from "../protocol/wire";
import { offerSwitch, quitHandler, showHandler } from "./show";
// Not split off: it is shown when there is no server left to load it from.
import QuitScreen from "./views/QuitScreen";

const Section = lazyChunk(() => import("./views/DesktopSection"));
const RETRY_MS = 500;

const setup: Setup = (ctx) => {
  const notifications = service("notifications");
  const groups = service("notification-groups");
  const prefs = service("prefs");
  const feedback = service("feedback");
  // Stays undefined unless this page is served by the app's own server.
  const [state, setState] = createSignal<DesktopState>();
  const [quit, setQuit] = createSignal(false);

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

  ctx.add("realtime.handler", {
    run: quitHandler({
      close: () => window.close(),
      gone: () => setQuit(true),
      later: (run, ms) => env.setTimeout(run, ms),
    }),
    types: ["desktop_quit"],
  });
  ctx.add("shell.blocker", { active: quit, view: QuitScreen }, { order: -1 });

  // So the next window opens where this one was.
  const reportView = () => {
    if (!state()) return;
    const view = JSON.stringify({ path: window.location.pathname });
    navigator.sendBeacon("/api/desktop/view", view);
  };
  window.addEventListener("pagehide", reportView);
  ctx.onCleanup(() => window.removeEventListener("pagehide", reportView));

  // The app only knows about this window once it reconnects, so after a restart it must not wait
  // out the usual back-off, or a second window gets opened beside this one.
  const realtime = service("realtime");
  createEffect(
    () => !!state() && realtime.connectionState() !== "connected",
    (lost) => {
      if (!lost) return;
      const timer = env.setInterval(() => {
        if (!realtime.send({ type: "ping" })) realtime.retryConnection();
      }, RETRY_MS);
      return () => env.clearInterval(timer);
    },
  );

  async function load() {
    const reply = await apiGet<DesktopState>("/api/desktop");
    if (!reply.ok) return;
    const known = state();
    // An updated app has other files than the ones this page was built from.
    if (known && known.build !== reply.build) return window.location.reload();
    setState({ background: reply.background, build: reply.build });
  }

  // A restarted app has forgotten everything, and the reconnect is how the page finds out.
  ctx.add("realtime.reconnect", () => {
    setQuit(false);
    send();
    void load().catch(() => {});
  });

  // Fails wherever the page is served by something other than the app.
  void load().catch(() => {});

  async function change(next: DesktopSettings) {
    try {
      if (next.background && !notifications.enabled()) notifications.setNotificationsEnabled(true);
      const reply = await apiPut<DesktopState>("/api/desktop/settings", next);
      if (!reply.ok) throw new Error("the app refused the change");
      setState({ background: reply.background, build: reply.build });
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
