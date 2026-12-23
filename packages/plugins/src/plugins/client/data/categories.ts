import type { PluginInfo } from "@slock/core";

const ORDER = [
  "Write",
  "Read and catch up",
  "Notifications",
  "People and channels",
  "Looks and layout",
  "Extras",
  "Developer",
  "Core",
];

const OTHER = "Other";

function rank(title: string) {
  if (title === OTHER) return ORDER.length + 1;
  const index = ORDER.indexOf(title);
  return index === -1 ? ORDER.length : index;
}

export function groupByCategory(plugins: PluginInfo[]) {
  const groups = new Map<string, PluginInfo[]>();
  for (const plugin of plugins) {
    const title = plugin.category ?? OTHER;
    groups.set(title, [...(groups.get(title) ?? []), plugin]);
  }
  return [...groups]
    .map(([title, members]) => ({ plugins: members, title }))
    .toSorted((a, b) => rank(a.title) - rank(b.title) || a.title.localeCompare(b.title));
}
