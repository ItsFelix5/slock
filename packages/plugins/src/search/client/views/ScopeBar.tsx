import { SegmentedControl, useShortcut } from "@slock/ui";
import { For, Show } from "solid-js";
import type { SearchSession } from "../engine/session";
import { SCOPE_PREFIXES, SWITCHER_SCOPES } from "../searchQuery";

const LABELS: Record<(typeof SWITCHER_SCOPES)[number], string> = {
  all: "All",
  canvases: "Canvases",
  channels: "Channels",
  files: "Files",
  lists: "Lists",
  people: "People",
};

const STEPS = [
  { id: "search.previousScope", key: "ArrowUp", label: "Previous search tab", step: -1 },
  { id: "search.nextScope", key: "ArrowDown", label: "Next search tab", step: 1 },
] as const;

export default function ScopeBar(props: {
  session: SearchSession;
  target: (element: Element) => boolean;
}) {
  for (const { id, key, label, step } of STEPS) {
    useShortcut({
      allowInInputs: true,
      combo: { key, mod: true },
      group: "Lists",
      handler: () => props.session.cycleScope(step),
      id,
      label,
      scope: "lists",
      target: (element) => props.target(element),
    });
  }
  return (
    <SegmentedControl class="search-scopes flex-shrink-0">
      <For each={SWITCHER_SCOPES}>
        {(scope) => (
          <button
            class={["segmented-control-btn", { active: props.session.typed().scope === scope }]}
            onClick={() => props.session.setScope(scope)}
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            {LABELS[scope]}
            <Show when={SCOPE_PREFIXES[scope]}>
              {(prefix) => <span class="search-scope-prefix">{prefix()}</span>}
            </Show>
          </button>
        )}
      </For>
    </SegmentedControl>
  );
}
