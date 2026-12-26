import type { Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import { apiGet } from "@slock/slack/client";
import { openLink } from "@slock/ui/linkClick";
import { createEffect, createSignal } from "solid-js";
import type { DesktopState } from "../contract";
import { offerSwitch, quitHandler, showHandler } from "./show";
// Not split off: it is shown when there is no server left to load it from.
import QuitScreen from "./views/QuitScreen";

const RETRY_MS = 500;

// What a window of the app does, signed in or not.
const setup: Setup = (ctx) => {
  const [state, setState] = createSignal<DesktopState>();
  const [quit, setQuit] = createSignal(false);
  ctx.provide("desktop-window", { changed: (next) => void setState(next), state });

  const env = ctx.get("env");
  ctx.add("realtime.handler", {
    run: showHandler({
      focus: () => window.focus(),
      hasFocus: () => document.hasFocus(),
      later: (run, ms) => env.setTimeout(run, ms),
      offerSwitch,
      open: openLink,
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
    // Signed out, the connection never counts as made, and only a lost one says "reconnecting".
    () => !!state() && realtime.connectionState() === "reconnecting",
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

  // A socket, not a signed in one: the connect screen has to come back to life too.
  ctx.add("realtime.open", () => {
    setQuit(false);
    void load().catch(() => {});
  });

  // Fails wherever the page is served by something other than the app.
  void load().catch(() => {});
};

export default setup;
