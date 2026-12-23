import type { ChannelId, ChannelSection, SectionSort, UserPrefs } from "@slock/types";

export type ChannelPlacementOutcome = "failed" | "applied" | "applied-with-warning";

export type ChannelPlacement =
  | { kind: "stars" }
  | { kind: "home" }
  | { kind: "section"; id: string };

export function isChannelPlacementApplied(outcome: ChannelPlacementOutcome): boolean {
  return outcome !== "failed";
}

export function sectionMoveTarget(
  sectionIds: string[],
  sectionId: string,
  direction: -1 | 1,
): string | null | undefined {
  const index = sectionIds.indexOf(sectionId);
  const destination = index + direction;
  if (index < 0 || destination < 0 || destination >= sectionIds.length) return;
  return direction === -1 ? sectionIds[destination] : (sectionIds[destination + 1] ?? null);
}

export function reorderSections(
  sections: ChannelSection[],
  sectionId: string,
  nextSectionId: string | null,
): ChannelSection[] | null {
  const moved = sections.find((section) => section.id === sectionId);
  if (!moved || nextSectionId === sectionId) return null;
  const without = sections.filter((section) => section.id !== sectionId);
  const target = nextSectionId
    ? without.findIndex((section) => section.id === nextSectionId)
    : without.length;
  if (target < 0) return null;
  const next = [...without.slice(0, target), moved, ...without.slice(target)];
  return next.every((section, index) => section.id === sections[index]?.id) ? null : next;
}

export function moveChannelBetweenSections(
  sections: ChannelSection[],
  channelId: ChannelId,
  targetSectionId: string | null,
): ChannelSection[] {
  return sections.map((section) => {
    if (section.type !== "standard") return section;
    if (section.id === targetSectionId && section.channelIds.includes(channelId)) return section;
    const others = section.channelIds.filter((id) => id !== channelId);
    return {
      ...section,
      channelIds: section.id === targetSectionId ? [...others, channelId] : others,
    };
  });
}

export function setSectionSidebarPreference(
  prefs: UserPrefs,
  sectionId: string,
  sidebar: ChannelSection["sidebar"] | undefined,
): UserPrefs {
  const sectionSidebar = { ...prefs.sectionSidebar };
  const channelSections = { ...prefs.channelSections };
  const entry = { ...channelSections[sectionId] };
  if (sidebar === undefined) {
    delete sectionSidebar[sectionId];
    entry.sidebar = undefined;
  } else {
    sectionSidebar[sectionId] = sidebar;
    entry.sidebar = sidebar;
  }
  channelSections[sectionId] = entry;
  return { ...prefs, sectionSidebar, channelSections };
}

export function setSectionSortPreference(
  prefs: UserPrefs,
  sectionId: string,
  sort: SectionSort,
): UserPrefs {
  return {
    ...prefs,
    channelSections: {
      ...prefs.channelSections,
      [sectionId]: { ...prefs.channelSections[sectionId], sort },
    },
    sectionSort: { ...prefs.sectionSort, [sectionId]: sort },
  };
}

export function setSectionCollapsedPreference(
  prefs: UserPrefs,
  sectionId: string,
  collapsed: boolean,
): UserPrefs {
  const sectionCollapsed = { ...prefs.sectionCollapsed };
  const channelSections = { ...prefs.channelSections };
  const entry = { ...channelSections[sectionId] };
  if (collapsed) {
    sectionCollapsed[sectionId] = true;
    entry.collapsed = true;
  } else {
    delete sectionCollapsed[sectionId];
    entry.collapsed = false;
  }
  channelSections[sectionId] = entry;
  return { ...prefs, sectionCollapsed, channelSections };
}
