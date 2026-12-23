import { AddRowButton, Button } from "@slock/ui";
import { createSignal, For } from "solid-js";
import {
  type Action,
  availableActions,
  type Condition,
  isComplete,
  type Rule,
} from "../rules/rule";
import ConditionRow from "./ConditionRow";
import { ACTION_LABELS } from "./ruleText";

const NEW_CONDITION: Condition = { field: "text", value: "" };

export default function RuleEditor(props: {
  initial: Rule;
  onCancel: () => void;
  onSave: (rule: Rule) => Promise<boolean>;
}) {
  const [draft, setDraft] = createSignal(props.initial);
  const [saving, setSaving] = createSignal(false);
  const actions = () => availableActions(draft().when);

  const setWhen = (when: Condition[]) => {
    const [first] = availableActions(when);
    const action = availableActions(when).includes(draft().action) ? draft().action : first;
    if (action) setDraft({ ...draft(), action, when });
  };

  const save = async () => {
    setSaving(true);
    const saved = await props.onSave(draft());
    setSaving(false);
    if (saved) props.onCancel();
  };

  return (
    <div class="rule-editor flex-col">
      <For each={draft().when}>
        {(condition, index) => (
          <ConditionRow
            condition={condition}
            onChange={(next) => setWhen(draft().when.map((c, i) => (i === index() ? next : c)))}
            onRemove={
              draft().when.length > 1
                ? () => setWhen(draft().when.filter((_, i) => i !== index()))
                : undefined
            }
          />
        )}
      </For>
      <AddRowButton
        icon="plus"
        label="Add condition"
        onClick={() => setWhen([...draft().when, NEW_CONDITION])}
      />
      <div class="rule-editor-footer flex-align-center">
        <span class="text-dim">Then</span>
        <select
          class="text-field select-field"
          onChange={(event) => {
            const action = actions().find((a: Action) => a === event.currentTarget.value);
            if (action) setDraft({ ...draft(), action });
          }}
          value={draft().action}
        >
          <For each={actions()}>{(a) => <option value={a}>{ACTION_LABELS[a]}</option>}</For>
        </select>
        <span class="rule-editor-actions flex-align-center">
          <Button onClick={props.onCancel} size="sm">
            Cancel
          </Button>
          <Button disabled={!isComplete(draft()) || saving()} onClick={() => void save()} size="sm">
            Save
          </Button>
        </span>
      </div>
    </div>
  );
}
