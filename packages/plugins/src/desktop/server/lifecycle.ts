import type { Env, TimerHandle } from "@slock/core";

// Long enough for a reload to reconnect before anything happens.
export const LISTEN_AFTER_MS = 5000;
export const EXIT_AFTER_MS = 30_000;

export function createLifecycle(deps: {
  env: Env;
  exit: () => void;
  listen: () => void;
  stopListening: () => void;
  // Without a tray icon or --background nothing is left to show it is running.
  staysAlive: () => boolean;
}) {
  const { env } = deps;
  const windows = new Set<unknown>();
  let listenTimer: TimerHandle | undefined;
  let exitTimer: TimerHandle | undefined;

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

  return {
    cancel,
    idle,
    hasWindow: () => windows.size > 0,
    opened(window: unknown) {
      windows.add(window);
      cancel();
      deps.stopListening();
    },
    closed(window: unknown) {
      if (windows.delete(window) && windows.size === 0) idle();
    },
  };
}
