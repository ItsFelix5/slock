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

function takeParams(...keys: string[]): (string | null)[] {
  const params = new URLSearchParams(location.search);
  const values = keys.map((key) => {
    const value = params.get(key);
    params.delete(key);
    return value;
  });
  if (values.some(Boolean)) {
    const rest = params.toString();
    history.replaceState(null, "", location.pathname + (rest ? `?${rest}` : ""));
  }
  return values;
}

export function consumeSharedProtocolLink(opener: {
  open: (target: SlackPermalinkTarget) => Promise<void>;
}): void {
  const [protocolUrl] = takeParams("url");
  if (!protocolUrl?.startsWith("web+slock:")) return;
  const target = parseSlackPermalink(`https:${protocolUrl.slice("web+slock:".length)}`);
  if (target) void opener.open(target);
}
