import { createQueue } from "@slock/core";
import { service } from "@slock/core/solid";
import { defineMutation, defineQuery, isNullArg } from "@slock/plugins/query/client/api";
import type { Overlay, Transaction } from "@slock/resource";
import type { ChannelId, ChannelSection, SectionSort, UserPrefs } from "@slock/types";
import { createMemo } from "solid-js";
import {
  moveChannelBetweenSections,
  reorderSections,
  setSectionCollapsedPreference,
  setSectionSidebarPreference,
  setSectionSortPreference,
} from "../api/sectionMutations";
import { setChannelSectionsPreference } from "../requests/channels";
import {
  createSection,
  deleteSection,
  fetchSections,
  renameSection,
  reorderSection,
} from "../requests/sections";

const feedback = service("feedback");

type CreatedSection = Awaited<ReturnType<typeof createSection>>;

interface SectionEdit {
  failure: string;
  key: string;
  optimistic?: (transaction: Transaction) => void;
  request: () => Promise<void>;
}

interface PreferenceWrite {
  change: (prefs: UserPrefs) => UserPrefs;
  failure?: string;
  key: string;
  prefs: UserPrefs;
  sectionId: string;
}

export function createChannelSections(deps: {
  userPrefs: () => UserPrefs | undefined;
  overlayUserPrefs: (change: (current: UserPrefs) => UserPrefs) => Overlay;
}) {
  const sectionsQuery = defineQuery<null, ChannelSection[]>({
    load: (_, { signal }) => fetchSections(signal),
    name: "channelSections",
    persist: {
      isArg: isNullArg,
      isData: (value): value is ChannelSection[] => Array.isArray(value),
      version: 1,
    },
  });
  const rawSections = sectionsQuery.state(() => null);
  const refreshSections = () => sectionsQuery.refresh(null).catch(() => undefined);

  const sections = createMemo(() => {
    const { data } = rawSections();
    if (!data) return data;
    const current = deps.userPrefs();
    const sectionSort = current?.sectionSort ?? {};
    const sectionSidebar = current?.sectionSidebar ?? {};
    return data.map((s) => {
      const sort = sectionSort[s.id];
      const sidebar = sectionSidebar[s.id] ?? s.sidebar;
      if (!sort && sidebar === s.sidebar) return s;
      return { ...s, sidebar, ...(sort ? { sort } : {}) };
    });
  });

  const holdChannelSection = (
    transaction: Transaction,
    channelId: ChannelId,
    sectionId: string | null,
  ) =>
    transaction.apply(sectionsQuery, null, (list) =>
      moveChannelBetweenSections(list, channelId, sectionId),
    );

  const structure = defineMutation<() => Promise<void>>({ mode: "queue", run: (job) => job() });
  const isSectionStructurePending = () => structure.pending();

  const changeStructure = <T>(job: () => Promise<T>) =>
    new Promise<T>((resolve, reject) => {
      void structure.run(() => job().then(resolve, reject));
    });

  const edit = defineMutation<SectionEdit>({
    onError: (error, { failure, key }) => {
      console.error(failure, error);
      feedback.flash(key, failure, "error");
    },
    optimistic: ({ optimistic }, transaction) => optimistic?.(transaction),
    run: ({ request }) =>
      changeStructure(async () => {
        await request();
        await refreshSections();
      }),
  });

  async function createChannelSection(
    name: string,
    feedbackKey = name,
  ): Promise<CreatedSection | null> {
    let created: CreatedSection | undefined;
    await edit.run({
      failure: "Failed to create section.",
      key: feedbackKey,
      request: async () => {
        created = await createSection(name);
      },
    });
    return created ?? null;
  }

  const renameChannelSection = (sectionId: string, name: string) =>
    edit.run({
      failure: "Failed to rename section.",
      key: sectionId,
      request: () => renameSection(sectionId, name),
    });

  const deleteChannelSection = (sectionId: string) =>
    edit.run({
      failure: "Failed to delete section.",
      key: sectionId,
      request: () => deleteSection(sectionId),
    });

  function reorderChannelSection(sectionId: string, nextSectionId: string | null) {
    if (!reorderSections(rawSections().data ?? [], sectionId, nextSectionId))
      return Promise.resolve(false);
    return edit.run({
      failure: "Failed to reorder section.",
      key: sectionId,
      optimistic: (transaction) =>
        transaction.apply(
          sectionsQuery,
          null,
          (list) => reorderSections(list, sectionId, nextSectionId) ?? list,
        ),
      request: () => reorderSection(sectionId, nextSectionId),
    });
  }

  const writes = createQueue(1);
  let accepted: UserPrefs;
  let unsent = 0;
  function writePreference({ change, prefs }: PreferenceWrite) {
    if (unsent++ === 0) accepted = prefs;
    return writes.run(async () => {
      try {
        const next = change(accepted);
        await setChannelSectionsPreference(next.channelSections);
        accepted = next;
      } finally {
        unsent--;
      }
    });
  }

  const preference = defineMutation<PreferenceWrite>({
    key: ({ key }) => key,
    onError: (error, { failure, sectionId }) => {
      console.error("Failed to save section preferences", error);
      if (failure) feedback.flash(sectionId, failure, "error");
    },
    optimistic: ({ change }, transaction) => transaction.hold(deps.overlayUserPrefs(change)),
    run: writePreference,
  });
  const sidebarKey = (sectionId: string) => `sidebar:${sectionId}`;
  const isSectionSidebarPending = (sectionId: string) => preference.pending(sidebarKey(sectionId));
  const sectionById = (sectionId: string) =>
    (sections() ?? []).find((candidate) => candidate.id === sectionId);

  function setChannelSectionSidebar(sectionId: string, sidebar: ChannelSection["sidebar"]) {
    const section = sectionById(sectionId);
    if (
      !section ||
      section.sidebar === sidebar ||
      isSectionStructurePending() ||
      isSectionSidebarPending(sectionId)
    )
      return Promise.resolve(false);

    const prefs = deps.userPrefs();
    if (!prefs) {
      feedback.flash(sectionId, "Preferences are unavailable. Try loading them again.", "error");
      return Promise.resolve(false);
    }
    feedback.clear(sectionId);
    return preference.run({
      change: (current) => setSectionSidebarPreference(current, sectionId, sidebar),
      failure: "Failed to update section filter.",
      key: sidebarKey(sectionId),
      prefs,
      sectionId,
    });
  }

  function toggleSectionFilter(sectionId: string) {
    const section = sectionById(sectionId);
    if (!section) return;
    void setChannelSectionSidebar(sectionId, section.sidebar === "all" ? "hid" : "all");
  }

  function setChannelSectionSort(sectionId: string, sort: SectionSort) {
    const prefs = deps.userPrefs();
    if (!prefs) return Promise.resolve(false);
    return preference.run({
      change: (current) => setSectionSortPreference(current, sectionId, sort),
      failure: "Failed to update section sort.",
      key: `sort:${sectionId}`,
      prefs,
      sectionId,
    });
  }

  const collapsedIds = createMemo(() => {
    const sectionCollapsed = deps.userPrefs()?.sectionCollapsed ?? {};
    return new Set(Object.keys(sectionCollapsed).filter((id) => sectionCollapsed[id]));
  });

  function toggleCategoryCollapsed(sectionId: string) {
    const prefs = deps.userPrefs();
    if (!prefs) return Promise.resolve(false);
    const collapsed = !prefs.sectionCollapsed[sectionId];
    return preference.run({
      change: (current) => setSectionCollapsedPreference(current, sectionId, collapsed),
      key: `collapsed:${sectionId}`,
      prefs,
      sectionId,
    });
  }

  return {
    changeStructure,
    holdChannelSection,
    shared: {
      collapsedIds,
      createChannelSection,
      deleteChannelSection,
      isSectionSidebarPending,
      isSectionStructurePending,
      renameChannelSection,
      reorderChannelSection,
      retrySections: refreshSections,
      setChannelSectionSidebar,
      setChannelSectionSort,
      sections,
      sectionsError: () => (rawSections().data ? undefined : rawSections().error),
      sectionsLoading: () => rawSections().data === undefined && rawSections().error === undefined,
      toggleCategoryCollapsed,
      toggleSectionFilter,
    },
  };
}
