import { takeOpenedParams } from "@slock/ui";
import { createSignal } from "solid-js";
import { parseSlackChannelLink, parseSlackPermalink } from "./slackPermalink";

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
      const text = takeOpenedParams("slock:took:share", "share-title", "share-text", "share-url")
        .filter(Boolean)
        .join("\n");
      if (text) setPendingShareText(text);
    },
    pendingShareText,
  };
}

// web+slock: is what the installed web app is registered for. Only addresses on Slack come back.
export function fromWebSlock(link: string): string | undefined {
  if (!link.startsWith("web+slock:")) return;
  const href = `https:${link.slice("web+slock:".length)}`;
  return parseSlackPermalink(href) || parseSlackChannelLink(href) ? href : undefined;
}

export function takeSharedProtocolLink(): string | undefined {
  const [link] = takeOpenedParams("slock:took:url", "url");
  if (link?.startsWith("slack:")) return link;
  return link ? fromWebSlock(link) : undefined;
}
