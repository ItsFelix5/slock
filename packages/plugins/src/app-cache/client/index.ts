import type { Setup } from "@slock/core";

const setup: Setup = (ctx) => {
  if (!("serviceWorker" in navigator)) return;
  const registered = navigator.serviceWorker.register("/sw.js").catch((error) => {
    console.warn("instant loading is unavailable", error);
  });
  // Turning the plugin off has to take the worker with it, or it keeps serving the cached app.
  ctx.onCleanup(() => void registered.then((registration) => registration?.unregister()));
};

export default setup;
