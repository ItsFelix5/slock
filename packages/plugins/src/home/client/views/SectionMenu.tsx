import { service } from "@slock/core/solid";
import type { SectionSort } from "@slock/types";
import { IconButton, Menu, MenuItem } from "@slock/ui";
import { For, Show } from "solid-js";
import type { Category } from "./categories";
import type { ChannelSections } from "./useChannelSections";
import "./rows/SidebarSection.css";

const dialogs = service("shell.dialogs");

const SORT_MODES: { label: string; sort: SectionSort }[] = [
  { label: "Sort by recent", sort: "recent" },
  { label: "Sort A to Z", sort: "default" },
];

export default function SectionMenu(props: { cat: Category; sections: ChannelSections }) {
  const {
    canMoveSection,
    deleteChannelSection,
    moveSection,
    sectionMenuOpen,
    sectionStructurePending,
    setSectionMenuOpen,
    setSectionSort,
    startRename,
  } = props.sections;
  const deleteSection = async () => {
    setSectionMenuOpen(null);

    const confirmed = await dialogs.confirm({
      confirmLabel: "Delete",
      danger: true,
      message: `Delete section "${props.cat.name}"? Its channels won't be removed from the workspace.`,
    });
    if (confirmed) void deleteChannelSection(props.cat.id);
  };

  return (
    <Menu
      align="end"
      class="sidebar-section-menu-wrap"
      onClose={() => setSectionMenuOpen(null)}
      open={sectionMenuOpen() === props.cat.id}
      panelClass="menu-panel sidebar-section-menu"
      trigger={
        <IconButton
          class="sidebar-section-menu-btn hover-hl"
          icon="ellipsis-vertical-filled"
          iconSize={14}
          onClick={() =>
            setSectionMenuOpen(sectionMenuOpen() === props.cat.id ? null : props.cat.id)
          }
        />
      }
    >
      <Show when={props.cat.custom}>
        <MenuItem disabled={sectionStructurePending()} onClick={() => startRename(props.cat)}>
          Rename
        </MenuItem>
      </Show>
      <Show when={props.cat.reorderable}>
        <For each={SORT_MODES}>
          {(mode) => (
            <MenuItem
              icon={props.cat.sort === mode.sort ? "check" : undefined}
              iconSize={14}
              onClick={() => {
                setSectionMenuOpen(null);
                void setSectionSort(props.cat.id, mode.sort);
              }}
            >
              {mode.label}
            </MenuItem>
          )}
        </For>
        <MenuItem
          disabled={sectionStructurePending() || !canMoveSection(props.cat.id, -1)}
          icon="arrow-up"
          iconSize={14}
          onClick={() => moveSection(props.cat.id, -1)}
        >
          Move up
        </MenuItem>
        <MenuItem
          disabled={sectionStructurePending() || !canMoveSection(props.cat.id, 1)}
          icon="arrow-down"
          iconSize={14}
          onClick={() => moveSection(props.cat.id, 1)}
        >
          Move down
        </MenuItem>
      </Show>
      <Show when={props.cat.custom}>
        <MenuItem danger disabled={sectionStructurePending()} onClick={deleteSection}>
          Delete section
        </MenuItem>
      </Show>
    </Menu>
  );
}
