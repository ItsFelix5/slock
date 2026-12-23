import { useEditShortcuts } from "@slock/ui";
import { createSignal, Show } from "solid-js";

export default function FileName(props: {
  disabled: boolean;
  href?: string;
  name: string;
  onRename?: (name: string) => void;
}) {
  const [renaming, setRenaming] = createSignal(false);
  const [draft, setDraft] = createSignal("");
  let input: HTMLInputElement | undefined;

  const startRename = () => {
    setDraft(props.name);
    setRenaming(true);
  };
  const commit = () => {
    if (!renaming()) return;
    setRenaming(false);
    props.onRename?.(draft());
  };

  useEditShortcuts({
    cancel: () => setRenaming(false),
    commit,
    enabled: renaming,
    root: () => input,
  });

  return (
    <Show
      fallback={
        <a
          class="composer-card-title truncate"
          href={props.href}
          rel="noopener noreferrer"
          target="_blank"
        >
          {props.name}
        </a>
      }
      when={props.onRename}
    >
      <Show
        fallback={
          <input
            class="composer-card-title composer-card-rename input-reset"
            onBlur={commit}
            onInput={(e) => setDraft(e.currentTarget.value)}
            ref={(el) => {
              input = el;
              requestAnimationFrame(() => el.select());
            }}
            value={draft()}
          />
        }
        when={!renaming()}
      >
        <button
          class="composer-card-title truncate btn-reset"
          disabled={props.disabled}
          onClick={startRename}
          type="button"
        >
          {props.name}
        </button>
      </Show>
    </Show>
  );
}
