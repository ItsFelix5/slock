import { IconButton, Select } from "@slock/ui";
import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import { type AccessOption, accessLabel } from "./accessLevels";

export default function AccessRow(props: {
  children: JSX.Element;
  class?: string;
  editLockedReason?: string;
  level: string;
  onLevel?: (level: string) => void;
  onRemove?: () => void;
  options: AccessOption[];
}) {
  const isLocked = (option: AccessOption) => !!props.editLockedReason && option.value !== "write";

  return (
    <div class={`file-detail-access-row ${props.class ?? ""}`}>
      <div class="file-detail-access-subject">{props.children}</div>
      <Show
        fallback={
          <span class="file-detail-access-level text-dim">
            {accessLabel(props.options, props.level)}
          </span>
        }
        when={props.onLevel}
      >
        {(onLevel) => (
          <Select
            class="file-detail-access-level"
            onChange={onLevel()}
            options={props.options.map((option) => ({
              ...option,
              disabled: isLocked(option),
              note: isLocked(option) ? props.editLockedReason : undefined,
            }))}
            value={props.level}
          />
        )}
      </Show>
      <Show fallback={<span />} when={props.onRemove}>
        {(onRemove) => (
          <IconButton
            icon="close"
            iconSize={14}
            aria-label="Remove"
            onClick={onRemove()}
            size="sm"
          />
        )}
      </Show>
    </div>
  );
}
