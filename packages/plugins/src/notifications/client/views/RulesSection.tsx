import { service } from "@slock/core/solid";
import { AddRowButton, Icon, InlineFeedback } from "@slock/ui";
import { createSignal, For, Show } from "solid-js";
import { type Rule, slackShape } from "../rules/rule";
import RowAction from "./RowAction";
import RuleEditor from "./RuleEditor";
import { ACTION_LABELS, describeRule } from "./ruleText";
import "./NotificationRules.css";

const feedback = service("feedback");
const rules = service("notification-rules");

const NEW_RULE: Rule = { id: "", action: "silence", when: [{ field: "text", value: "" }] };

function feedbackKey(rule: Rule): string | undefined {
  const shape = slackShape(rule);
  if (!shape) return;
  return shape.kind === "word" ? "pingwords" : shape.channelId;
}

export default function RulesSection() {
  const [editing, setEditing] = createSignal<Rule>();

  return (
    <div class="settings-section">
      <div class="settings-section-title flex-between">
        Rules
        <AddRowButton
          disabled={!rules.ready()}
          icon="plus"
          label="Add rule"
          onClick={() => setEditing(NEW_RULE)}
        />
      </div>
      <Show when={editing()}>
        {(rule) => (
          <RuleEditor
            initial={rule()}
            onCancel={() => setEditing(undefined)}
            onSave={(next) => rules.save(next, rule().id ? rule() : undefined)}
          />
        )}
      </Show>
      <Show
        fallback={<div class="settings-list-empty text-dim text-sm">No rules yet.</div>}
        when={rules.rules().length > 0}
      >
        <div class="settings-list flex-col">
          <For each={rules.rules()}>
            {(rule) => (
              <div class="settings-list-row flex-between">
                <button
                  class="settings-list-row-name btn-reset truncate"
                  disabled={rules.isPending(rule)}
                  onClick={() => setEditing(rule)}
                  type="button"
                >
                  {describeRule(rule.when)}
                </button>
                <InlineFeedback
                  class="settings-list-row-feedback truncate"
                  feedback={feedback.get(feedbackKey(rule) ?? rule.id)}
                  priority={2}
                />
                <span class="text-dim text-sm">{ACTION_LABELS[rule.action]}</span>
                <RowAction disabled={rules.isPending(rule)} onClick={() => void rules.remove(rule)}>
                  <Icon name="close" size={12} />
                </RowAction>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
