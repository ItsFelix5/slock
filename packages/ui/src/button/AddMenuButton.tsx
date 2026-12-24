import { createSignal, For } from "solid-js";
import Menu from "../overlay/menu/Menu";
import MenuItem from "../overlay/menu/MenuItem";
import AddRowButton from "./AddRowButton";

interface AddMenuButtonProps {
  class?: string;
  items: { label: string; onSelect: () => void }[];
  label: string;
}

export default function AddMenuButton(props: AddMenuButtonProps) {
  const [open, setOpen] = createSignal(false);

  return (
    <Menu
      class={props.class}
      onClose={() => setOpen(false)}
      open={open()}
      trigger={<AddRowButton icon="plus" label={props.label} onClick={() => setOpen(!open())} />}
    >
      <For each={props.items}>
        {(item) => (
          <MenuItem
            onClick={() => {
              setOpen(false);
              item.onSelect();
            }}
          >
            {item.label}
          </MenuItem>
        )}
      </For>
    </Menu>
  );
}
