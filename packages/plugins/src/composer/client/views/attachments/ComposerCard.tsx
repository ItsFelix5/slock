import { IconButton } from "@slock/ui";
import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import { INLINE_IMAGE_TYPE } from "../../lib/inlineImages";
import "./ComposerCard.css";

export default function ComposerCard(props: {
  children: JSX.Element;
  class?: string;
  disabled?: boolean;
  inline?: { insert: () => void; key: string };
  onRemove: () => void;
  progress?: number;
}) {
  return (
    <div
      class={["composer-card", props.class]}
      draggable={props.inline && !props.disabled ? "true" : "false"}
      onDragStart={(e) => {
        if (!(props.inline && e.dataTransfer)) return;
        e.dataTransfer.setData(INLINE_IMAGE_TYPE, props.inline.key);
        e.dataTransfer.effectAllowed = "move";
      }}
    >
      {props.children}
      <Show when={props.inline}>
        {(inline) => (
          <IconButton
            class="composer-card-inline icon-shift"
            disabled={props.disabled}
            icon="image-input"
            onClick={inline().insert}
            size="sm"
          />
        )}
      </Show>
      <IconButton
        class="composer-card-remove icon-shift"
        disabled={props.disabled}
        icon="close"
        onClick={props.onRemove}
        size="sm"
      />
      <Show when={(props.progress ?? 1) < 1}>
        <span class="composer-card-progress" style={{ "--progress": props.progress }} />
      </Show>
    </div>
  );
}
