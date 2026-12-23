import { service } from "@slock/core/solid";
import type { ChannelId } from "@slock/types";
import { ariaBoolean, InlineFeedback, useEditShortcuts } from "@slock/ui";
import { type Accessor, createMemo, For, Show } from "solid-js";
import { useChannelRows } from "./channelRows";
import { useHeldOrder } from "./lib/heldOrder";
import ChannelRow from "./rows/ChannelRow";
import { DmRow } from "./rows/DmRow";
import { SidebarSectionCaretRow } from "./rows/SidebarSectionCaretRow";
import SectionMenu from "./SectionMenu";
import type { ChannelSections } from "./useChannelSections";

const feedback = service("feedback");

function CategoryChannelRow(props: {
  catId: string;
  channelId: ChannelId;
  sections: ChannelSections;
}) {
  const unread = service("unread");
  const channel = createMemo(() => props.sections.channelById().get(props.channelId));
  const channelRows = useChannelRows();
  return (
    <Show when={channel()}>
      {(ch) => (
        <Show when={props.sections.isChannelShown(props.catId, ch())}>
          <ChannelRow channel={ch()} unread={unread.isChannelUnread(props.channelId)} />
          <For each={channelRows.rows()}>
            {(row) => {
              const RowView = row.view;
              return <RowView channelId={props.channelId} />;
            }}
          </For>
        </Show>
      )}
    </Show>
  );
}

export default function CategorySection(props: {
  id: string;
  rowsHeld: Accessor<boolean>;
  sections: ChannelSections;
}) {
  const sections = () => props.sections;
  let sectionRef: HTMLDivElement | undefined;
  useEditShortcuts({
    cancel: () => sections().setRenamingId(null),
    commit: () => void sections().commitRename(),
    enabled: () => sections().renamingId() === props.id,
    root: () => sectionRef,
  });
  const cat = createMemo(() =>
    sections()
      .categories()
      .find((c) => c.id === props.id),
  );
  const hiddenUnread = () => {
    const category = cat();
    return !!category && sections().hasHiddenUnread(category);
  };
  const channelIds = useHeldOrder(props.rowsHeld, () => cat()?.channels.map((ch) => ch.id) ?? []);
  const dmIds = useHeldOrder(props.rowsHeld, () => {
    const category = cat();
    return (category ? sections().categoryDms(category) : [])
      .filter((dm) => sections().isDmShown(props.id, dm))
      .map((dm) => dm.id);
  });
  const collapsed = () => sections().collapsed().has(props.id);
  const onLabelClick = () => {
    if (!cat()?.dm) sections().toggleSectionFilter(props.id);
    if (collapsed()) sections().toggleCategory(props.id);
  };
  const dragging = () => cat()?.reorderable && sections().draggingSectionId() === props.id;
  const dropping = (before: boolean) =>
    cat()?.reorderable &&
    sections().dropTarget()?.id === props.id &&
    sections().dropTarget()?.before === before &&
    sections().draggingSectionId() !== props.id;
  return (
    <div
      class={[
        "sidebar-section",
        {
          "sidebar-section-dragging": dragging(),
          "sidebar-section-drop-after": dropping(false),
          "sidebar-section-drop-before": dropping(true),
          "sidebar-section-drop-into": sections().channelDrop.isOver(props.id),
        },
      ]}
      data-reorderable={cat()?.reorderable ? "true" : undefined}
      data-section-id={props.id}
      onDragLeave={sections().channelDrop.leave}
      onDragOver={(e) => sections().channelDrop.over(e, cat())}
      onDrop={(e) => sections().channelDrop.drop(e, cat())}
      ref={sectionRef}
    >
      <div
        class={[
          "sidebar-section-header flex-align-center",
          {
            "sidebar-section-header-draggable":
              cat()?.reorderable && !sections().sectionStructurePending(),
          },
        ]}
        draggable={ariaBoolean(
          !!cat()?.reorderable &&
            sections().renamingId() !== props.id &&
            !sections().sectionStructurePending(),
        )}
        onContextMenu={(e) => {
          if (!cat()?.reorderable) return;
          e.preventDefault();
          sections().setSectionMenuOpen(props.id);
        }}
        onDragEnd={sections().handleSectionDragEnd}
        onDragStart={(e) => cat()?.reorderable && sections().handleSectionDragStart(e, props.id)}
      >
        <Show
          fallback={
            <input
              aria-busy={ariaBoolean(sections().sectionStructurePending())}
              autofocus
              class="sidebar-section-rename-input field-surface"
              onBlur={() => void sections().commitRename()}
              onInput={(e) => sections().setRenameValue(e.currentTarget.value)}
              readonly={sections().sectionStructurePending()}
              value={sections().renameValue()}
            />
          }
          when={sections().renamingId() !== props.id}
        >
          <SidebarSectionCaretRow
            caretIcon={
              collapsed()
                ? "caret-right-filled"
                : cat()?.sidebar === "hid"
                  ? "section"
                  : "caret-down-filled"
            }
            label={cat()?.name ?? ""}
            labelAriaLabel={`Toggle read channels in ${cat()?.name ?? ""}`}
            onLabelClick={cat()?.dm && !collapsed() ? undefined : onLabelClick}
            onToggleOpen={() => sections().toggleCategory(props.id)}
            open={!collapsed()}
            unread={hiddenUnread()}
          />
        </Show>
        <InlineFeedback
          class="sidebar-section-feedback truncate"
          feedback={feedback.get(props.id)}
        />
        <Show when={sections().renamingId() !== props.id && cat()?.reorderable ? cat() : undefined}>
          {(c) => <SectionMenu cat={c()} sections={sections()} />}
        </Show>
      </div>
      <div>
        <For each={channelIds()}>
          {(channelId) => (
            <CategoryChannelRow catId={props.id} channelId={channelId} sections={sections()} />
          )}
        </For>
        <For each={dmIds()}>{(id) => <DmRow dmId={id} />}</For>
      </div>
    </div>
  );
}
