export type Launch = (command: string[]) => void;

export function findBrowser(
  names: string[],
  which: (name: string) => string | null,
): string | undefined {
  return names.map((name) => which(name)).find((path) => path !== null) ?? undefined;
}

export const spawnDetached: Launch = (command) => {
  // Its own process group, so quitting the app does not take the browser with it.
  Bun.spawn(command, {
    detached: true,
    stderr: "ignore",
    stdin: "ignore",
    stdout: "ignore",
  }).unref();
};

// An app window in the user's own browser. Without a Chromium browser it is an ordinary tab.
export function createOpener(deps: {
  browsers: string[];
  fallback: (url: string) => string[] | undefined;
  launch: Launch;
  which: (name: string) => string | null;
}) {
  return (url: string) => {
    const browser = findBrowser(deps.browsers, deps.which);
    if (browser) return deps.launch([browser, `--app=${url}`, "--no-first-run"]);
    const [opener, ...rest] = deps.fallback(url) ?? [];
    const path = opener && deps.which(opener);
    if (path) return deps.launch([path, ...rest]);
    console.error(`no browser found, open ${url} yourself`);
  };
}
