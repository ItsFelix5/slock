import { IconButton } from "@slock/ui";
import { For } from "solid-js";

export type MemberItem = { label: string; note?: string; pending?: boolean };

export default function MemberList(props: {
  items: MemberItem[];
  onRemove: (index: number) => void;
}) {
  return (
    <For each={props.items}>
      {(item, index) => (
        <div class="disclosure-field">
          <span class="truncate">{item.label}</span>
          <span class="disclosure-end">
            <span class="text-dim text-sm">{item.note}</span>
            <IconButton
              disabled={item.pending}
              icon="close"
              iconSize={12}
              onClick={() => props.onRemove(index())}
              size="sm"
            />
          </span>
        </div>
      )}
    </For>
  );
}
