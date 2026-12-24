const BROWSERS = [
  "google-chrome-stable",
  "google-chrome",
  "chromium",
  "chromium-browser",
  "brave-browser",
  "brave",
  "helium",
  "ungoogled-chromium",
  "microsoft-edge-stable",
  "vivaldi",
];

export type Launch = (command: string[]) => void;

export function findBrowser(
  chosen: string | undefined,
  which: (name: string) => string | null,
): string | undefined {
  const names = chosen ? [chosen] : BROWSERS;
  return names.map((name) => which(name)).find((path) => path !== null) ?? undefined;
}

export const spawnDetached: Launch = (command) => {
  Bun.spawn(command, { stderr: "ignore", stdin: "ignore", stdout: "ignore" }).unref();
};

// An app window in the user's own browser. Without a Chromium browser it is an ordinary tab.
export function createOpener(deps: {
  chosen: string | undefined;
  launch: Launch;
  which: (name: string) => string | null;
}) {
  return (url: string) => {
    const browser = findBrowser(deps.chosen, deps.which);
    if (browser) return deps.launch([browser, `--app=${url}`, "--no-first-run"]);
    const opener = deps.which("xdg-open");
    if (opener) return deps.launch([opener, url]);
    console.error(`no browser found, open ${url} yourself`);
  };
}
