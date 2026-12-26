// The shell has rewritten the address bar by the time plugins are set up, so these come from the
// address the page was opened with. The mark stops a plugin restart from replaying them.
export function takeOpenedParams(taken: string, ...keys: string[]): (string | null)[] {
  const opened = performance.getEntriesByType("navigation")[0]?.name;
  if (!opened || performance.getEntriesByName(taken).length) return keys.map(() => null);
  performance.mark(taken);
  const params = new URL(opened).searchParams;
  return keys.map((key) => params.get(key));
}
