import ComposeChannelPicker from "@slock/plugins/composer/client/api/pickers/ComposeChannelPicker";
import ComposeUserPicker from "@slock/plugins/composer/client/api/pickers/ComposeUserPicker";
import { Icon, Switch } from "@slock/ui";
import { createSignal, For, Show } from "solid-js";
import { type Condition, FIELDS, type Field } from "../rules/rule";
import { FIELD_LABELS, KIND_OPTIONS, valueLabel, verbs } from "./ruleText";

const firstValue = (field: Field) => (field === "kind" ? (KIND_OPTIONS[0]?.key ?? "") : "");

export default function ConditionRow(props: {
  condition: Condition;
  onChange: (condition: Condition) => void;
  onRemove?: () => void;
}) {
  const [picking, setPicking] = createSignal(false);
  const field = () => props.condition.field;
  const change = (patch: Partial<Condition>) => props.onChange({ ...props.condition, ...patch });
  const pick = (value: string) => {
    change({ value });
    setPicking(false);
  };

  return (
    <div class="rule-condition flex-col">
      <div class="rule-condition-main flex-align-center">
        <select
          class="text-field select-field"
          onChange={(event) => {
            const next = FIELDS.find((f) => f === event.currentTarget.value);
            if (next)
              props.onChange({ field: next, not: props.condition.not, value: firstValue(next) });
          }}
          value={field()}
        >
          <For each={FIELDS}>{(f) => <option value={f}>{FIELD_LABELS[f]}</option>}</For>
        </select>
        <select
          class="text-field select-field"
          onChange={(event) => change({ not: event.currentTarget.value === "not" })}
          value={props.condition.not ? "not" : "is"}
        >
          <option value="is">{verbs(field())[0]}</option>
          <option value="not">{verbs(field())[1]}</option>
        </select>
        <Show when={field() === "text"}>
          <input
            class="text-field rule-value"
            onInput={(event) => change({ value: event.currentTarget.value })}
            placeholder="Word or phrase"
            type="text"
            value={props.condition.value}
          />
        </Show>
        <Show when={field() === "kind"}>
          <select
            class="text-field select-field rule-value"
            onChange={(event) => change({ value: event.currentTarget.value })}
            value={props.condition.value}
          >
            <For each={KIND_OPTIONS}>{(o) => <option value={o.key}>{o.label}</option>}</For>
          </select>
        </Show>
        <Show when={field() === "channel" || field() === "sender"}>
          <button
            class="text-field rule-value rule-pick btn-reset truncate"
            onClick={() => setPicking(true)}
            type="button"
          >
            {props.condition.value ? valueLabel(props.condition) : "Choose…"}
          </button>
        </Show>
        <Show when={props.onRemove}>
          <button class="btn-reset text-muted rule-remove" onClick={props.onRemove} type="button">
            <Icon name="close" size={12} />
          </button>
        </Show>
      </div>
      <Show when={field() === "text"}>
        <div class="rule-options flex-align-center">
          <label class="flex-align-center">
            <Switch
              checked={!!props.condition.matchCase}
              onChange={(matchCase) => change({ matchCase })}
            />
            Match case
          </label>
          <label class="flex-align-center">
            <Switch
              checked={!!props.condition.wholeWord}
              onChange={(wholeWord) => change({ wholeWord })}
            />
            Whole word
          </label>
        </div>
      </Show>
      <Show when={picking()}>
        <div class="rule-picker">
          <Show
            fallback={
              <ComposeUserPicker
                includeCurrentUser
                onClose={() => setPicking(false)}
                onSelect={pick}
              />
            }
            when={field() === "channel"}
          >
            <ComposeChannelPicker onClose={() => setPicking(false)} onSelect={pick} />
          </Show>
        </div>
      </Show>
    </div>
  );
}
