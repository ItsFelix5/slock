import type { Env, TimerHandle } from "@slock/core";
import { quitEvent, showEvent } from "../protocol/wire";

// Long enough for a reload to reconnect before anything happens.
export const LISTEN_AFTER_MS = 1500;
export const EXIT_AFTER_MS = 30_000;
// A browser starting up takes a while to connect, and asking again meanwhile must not add a window.
export const OPENING_MS = 8000;
// The page needs a moment to take its new title before the window can be found by it.
export const RAISE_MS = 300;
// Time for a window that was asked to close to go.
export const CLOSE_MS = 500;

export type AppWindow = { send(data: string): unknown };

// Owns the one window: what opens it, and what happens once it is gone.
export function createLifecycle(deps: {
  env: Env;
  exit: () => void;
  close: () => void;
  // `view` is where the last window was, for when there is no link to open instead.
  launch: (url: string | undefined, view: string | undefined) => void;
  listen: () => void;
  raise: () => void;
  remember: (open: boolean) => void;
  stopListening: () => void;
  // Without a tray icon or --background nothing is left to show it is running.
  staysAlive: () => boolean;
}) {
  const { env } = deps;
  const windows = new Set<AppWindow>();
  let listenTimer: TimerHandle | undefined;
  let exitTimer: TimerHandle | undefined;
  let openingUntil = 0;
  let waiting: string | undefined;
  let view: string | undefined;
  let quitting = false;

  function cancel() {
    env.clearTimeout(listenTimer);
    env.clearTimeout(exitTimer);
  }

  function idle() {
    cancel();
    listenTimer = env.setTimeout(deps.listen, LISTEN_AFTER_MS);
    exitTimer = env.setTimeout(() => {
      if (!deps.staysAlive()) deps.exit();
    }, EXIT_AFTER_MS);
  }

  const latest = () => [...windows].at(-1);
  function show(window: AppWindow, url: string | undefined) {
    window.send(JSON.stringify(showEvent(url)));
    env.setTimeout(deps.raise, RAISE_MS);
  }

  return {
    cancel,
    idle,
    hasWindow: () => windows.size > 0,
    open(url?: string) {
      const current = latest();
      if (current) return void show(current, url);
      if (env.now() < openingUntil) {
        waiting = url ?? waiting;
        return;
      }
      openingUntil = env.now() + OPENING_MS;
      deps.launch(url, view);
    },
    viewed(path: string | undefined) {
      view = path;
    },
    // A window left behind would be a page with nothing behind it.
    quit() {
      cancel();
      quitting = true;
      if (windows.size === 0) return deps.exit();
      for (const window of windows) window.send(JSON.stringify(quitEvent()));
      // The page needs a moment to close itself, or to take the title it can be found by.
      env.setTimeout(() => {
        if (windows.size > 0) deps.close();
        env.setTimeout(deps.exit, CLOSE_MS);
      }, RAISE_MS);
    },
    // The page can act on messages now, not merely receive them.
    ready() {
      const current = latest();
      if (current && waiting) show(current, waiting);
      waiting = undefined;
    },
    opened(window: AppWindow) {
      windows.add(window);
      openingUntil = 0;
      cancel();
      deps.stopListening();
      deps.remember(true);
    },
    closed(window: AppWindow) {
      if (!windows.delete(window) || windows.size > 0) return;
      deps.remember(false);
      if (!quitting) idle();
    },
  };
}
