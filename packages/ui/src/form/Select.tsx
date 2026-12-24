import { createSignal, For, Show } from "solid-js";
import Icon from "../media/Icon";
import Menu from "../overlay/menu/Menu";
import MenuItem from "../overlay/menu/MenuItem";
import "./Select.css";

export interface SelectOption {
  disabled?: boolean;
  label: string;
  note?: string;
  value: string;
}

interface SelectProps {
  class?: string;
  compact?: boolean;
  disabled?: boolean;
  id?: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  value: string;
}

export default function Select(props: SelectProps) {
  const [open, setOpen] = createSignal(false);
  const selected = () => props.options.find((option) => option.value === props.value);

  return (
    <Menu
      class={["select", props.class]}
      onClose={() => setOpen(false)}
      open={open()}
      panelClass="menu-panel select-menu"
      trigger={
        <button
          class={["select-trigger", "text-field", { "select-compact": props.compact }]}
          disabled={props.disabled}
          id={props.id}
          onClick={() => setOpen(!open())}
          type="button"
        >
          <span class={["truncate", { "text-dim": !selected() }]}>
            {selected()?.label ?? props.placeholder ?? ""}
          </span>
          <Icon class="select-caret" name="caret-down" size={12} />
        </button>
      }
    >
      <For each={props.options}>
        {(option) => (
          <MenuItem
            disabled={option.disabled}
            onClick={() => {
              props.onChange(option.value);
              setOpen(false);
            }}
          >
            <span class="truncate">{option.label}</span>
            <Show when={option.note}>
              <span class="text-dim select-note">{option.note}</span>
            </Show>
            <Show when={option.value === props.value}>
              <Icon class="menu-item-check" name="check" size={14} />
            </Show>
          </MenuItem>
        )}
      </For>
    </Menu>
  );
}
