import { createSignal } from "solid-js";
import { parseSlackPermalink, type SlackPermalinkTarget } from "./slackPermalink";

declare global {
  interface Window {
    launchQueue?: { setConsumer(consumer: (launch: { targetURL?: string }) => void): void };
  }
}

// The installed app keeps its one window when a link, a share or the launcher opens it, so the
// window has to go where the launch points by itself.
export function followLaunches(): void {
  const loaded = performance.getEntriesByType("navigation")[0]?.name;
  let first = true;
  window.launchQueue?.setConsumer(({ targetURL }) => {
    // The launch that opened this window reports the address it has already loaded.
    const opening = first && targetURL === loaded;
    first = false;
    // Opening the app from its icon should only bring the window forward.
    if (opening || !targetURL || targetURL === `${location.origin}/`) return;
    location.assign(targetURL);
  });
}

export function createIncomingShare() {
  const [pendingShareText, setPendingShareText] = createSignal<string>();
  return {
    clearPendingShare: () => setPendingShareText(undefined),
    consumeShareTarget(): void {
      const text = takeParams("share-title", "share-text", "share-url").filter(Boolean).join("\n");
      if (text) setPendingShareText(text);
    },
    pendingShareText,
  };
}

// The shell has rewritten the address bar by the time plugins are set up, so these come from the
// address the page was opened with. The mark stops a plugin restart from replaying them.
function takeParams(...keys: string[]): (string | null)[] {
  const opened = performance.getEntriesByType("navigation")[0]?.name;
  const taken = `slock:took:${keys.join()}`;
  if (!opened || performance.getEntriesByName(taken).length) return keys.map(() => null);
  performance.mark(taken);
  const params = new URL(opened).searchParams;
  return keys.map((key) => params.get(key));
}

export function takeSharedProtocolLink(): SlackPermalinkTarget | undefined {
  const [protocolUrl] = takeParams("url");
  if (!protocolUrl?.startsWith("web+slock:")) return;
  return parseSlackPermalink(`https:${protocolUrl.slice("web+slock:".length)}`) ?? undefined;
}
