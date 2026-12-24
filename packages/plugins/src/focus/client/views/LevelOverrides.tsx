import { service } from "@slock/core/solid";
import { isLevel, LEVEL_SELECT_OPTIONS } from "@slock/plugins/notification-groups/client/api";
import { AddMenuButton, IconButton, Select } from "@slock/ui";
import { For, Show } from "solid-js";
import type { Profile } from "../profiles";

const groups = service("notification-groups");

export default function LevelOverrides(props: {
  onChange: (overrides: Profile["overrides"]) => void;
  overrides: Profile["overrides"];
}) {
  const unset = () => groups.groupList().filter((group) => !(group.id in props.overrides));
  const set = (id: string, level: string) => {
    if (isLevel(level)) props.onChange({ ...props.overrides, [id]: level });
  };
  const clear = (id: string) => {
    const { [id]: _removed, ...rest } = props.overrides;
    props.onChange(rest);
  };

  return (
    <>
      <div class="disclosure-label">Group levels</div>
      <For
        each={groups.groupList().filter((group) => group.id in props.overrides)}
        fallback={<div class="disclosure-empty">Same as usual</div>}
      >
        {(group) => (
          <div class="disclosure-field">
            <span class="truncate">{group.name}</span>
            <span class="disclosure-end">
              <Select
                compact
                onChange={(level) => set(group.id, level)}
                options={LEVEL_SELECT_OPTIONS}
                value={props.overrides[group.id] ?? "silence"}
              />
              <IconButton icon="close" iconSize={12} onClick={() => clear(group.id)} size="sm" />
            </span>
          </div>
        )}
      </For>
      <Show when={unset().length}>
        <AddMenuButton
          class="disclosure-action"
          items={unset().map((group) => ({
            label: group.name,
            onSelect: () => set(group.id, "silence"),
          }))}
          label="Change a group"
        />
      </Show>
    </>
  );
}
