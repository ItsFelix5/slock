import { type Context, defined } from "@slock/core";
import { createLocalPref } from "@slock/plugins/slack/client/api/localPref";
import { Switch } from "@slock/ui";
import type { Accessor } from "solid-js";
import { For } from "solid-js";

type SwitchSetting = { default: boolean; label: string };
type TextSetting = { default: string; label: string };

type KeysWith<Fields, Value> = {
  [Key in keyof Fields]: Fields[Key] extends { default: Value } ? Key : never;
}[keyof Fields] &
  string;

const isSwitch = (field: SwitchSetting | TextSetting): field is SwitchSetting =>
  typeof field.default === "boolean";

export function definePluginSettings<Fields extends Record<string, SwitchSetting | TextSetting>>(
  ctx: Context,
  fields: Fields,
) {
  const rows = Object.entries(fields).map(([key, field]) => {
    const pref = `${ctx.id}.${key}`;
    if (isSwitch(field)) {
      const [value, setValue] = createLocalPref(pref, field.default);
      return {
        control: () => <Switch checked={value()} onChange={setValue} />,
        key,
        label: field.label,
        value,
      };
    }
    const [value, setValue] = createLocalPref(pref, field.default);
    return {
      control: () => (
        <input
          class="settings-status-input text-field"
          onChange={(event) => setValue(event.currentTarget.value)}
          spellcheck={false}
          type="text"
          value={value()}
        />
      ),
      key,
      label: field.label,
      value,
    };
  });
  const valueByKey = new Map(rows.map((row) => [row.key, row.value]));

  ctx.add("plugins.settings", {
    plugin: ctx.id,
    view: () => (
      <For each={rows}>
        {(row) => (
          <div class="settings-row flex-between">
            <div class="settings-row-label">{row.label}</div>
            {row.control()}
          </div>
        )}
      </For>
    ),
  });

  function setting(key: KeysWith<Fields, boolean>): Accessor<boolean>;
  function setting(key: KeysWith<Fields, string>): Accessor<string>;
  function setting(key: string): Accessor<boolean> | Accessor<string> {
    return defined(valueByKey.get(key));
  }
  return setting;
}
