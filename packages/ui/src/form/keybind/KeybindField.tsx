import { For, Show } from "solid-js";
import { comboParts, type ShortcutCombo } from "../../shortcutCombo";
import { useKeybindRecorder } from "./keybindRecorder";
import "./KeybindField.css";
import "./Keycap.css";
import IconButton from "../../button/IconButton";

interface KeybindFieldProps {
  combo: ShortcutCombo | null;
  isCustom: boolean;
  label: string;
  onChange: (combo: ShortcutCombo | null) => void;
  onReset: () => void;
}

function Keycaps(props: { keys: readonly string[] }) {
  return (
    <span class="keycaps">
      <For each={props.keys}>{(key) => <kbd class="keycap">{key}</kbd>}</For>
    </span>
  );
}

export default function KeybindField(props: KeybindFieldProps) {
  const { recording, start } = useKeybindRecorder((combo) => props.onChange(combo));

  return (
    <div class="keybind-field flex-align-center">
      <button
        aria-label={`Change keybind for ${props.label}`}
        class={["keybind-field-btn btn-reset", { recording: recording() }]}
        data-nav-row
        onClick={start}
        type="button"
      >
        <Show when={!recording()} fallback="Press keys…">
          <Show when={props.combo} fallback={<span class="text-dim">Not set</span>}>
            {(combo) => <Keycaps keys={comboParts(combo())} />}
          </Show>
        </Show>
      </button>
      <Show when={props.isCustom}>
        <IconButton icon="rotate" size="md" onClick={props.onReset} />
      </Show>
    </div>
  );
}
