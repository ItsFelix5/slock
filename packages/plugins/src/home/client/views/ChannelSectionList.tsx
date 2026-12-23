import { sameItems } from "@slock/core";
import { service } from "@slock/core/solid";
import { type Accessor, createMemo, For } from "solid-js";
import type { HomeSectionProps } from "../api";
import CategorySection from "./CategorySection";
import { useChannelSections } from "./useChannelSections";

const sidebarStore = service("sidebar");

export default function ChannelSectionList(
  props: HomeSectionProps & { hideMuted: boolean; rowsHeld: Accessor<boolean> },
) {
  const sections = useChannelSections(props.unreadsOnly, () => props.hideMuted);
  sidebarStore.provideCycle(10, sections.cycleTargets);
  const categoryIds = createMemo(() => sections.categories().map((c) => c.id), {
    equals: sameItems,
  });
  return (
    <div
      class="sidebar-section-list"
      onDragLeave={sections.handleSectionsDragLeave}
      onDragOver={sections.handleSectionsDragOver}
      onDrop={sections.handleSectionDrop}
      ref={sections.setSectionListRef}
    >
      <For each={categoryIds()}>
        {(id) => <CategorySection id={id} rowsHeld={props.rowsHeld} sections={sections} />}
      </For>
    </div>
  );
}
