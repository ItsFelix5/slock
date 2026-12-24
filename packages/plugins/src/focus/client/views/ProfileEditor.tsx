import { service } from "@slock/core/solid";
import { Button, Switch } from "@slock/ui";
import { For, Show } from "solid-js";
import type { Profile } from "../profiles";
import LevelOverrides from "./LevelOverrides";
import ScheduleFields from "./ScheduleFields";
import "./ProfileEditor.css";

const focus = service("focus");

export default function ProfileEditor(props: { focusName: boolean; profile: Profile }) {
  const { focusName } = props;
  const change = (patch: Partial<Profile>) => focus.saveProfile({ ...props.profile, ...patch });
  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((other) => other !== id) : [...list, id];

  return (
    <>
      <input
        class="text-field"
        onInput={(event) => change({ name: event.currentTarget.value })}
        placeholder="Name"
        ref={(element) => {
          if (focusName)
            queueMicrotask(() => {
              element.focus();
              element.select();
            });
        }}
        type="text"
        value={props.profile.name}
      />
      <label class="disclosure-field">
        Do not disturb
        <Switch checked={props.profile.dnd} onChange={(dnd) => change({ dnd })} />
      </label>
      <label class="disclosure-field">
        Set me away
        <Switch checked={props.profile.away} onChange={(away) => change({ away })} />
      </label>
      <label class="disclosure-field">
        Set a status
        <Switch
          checked={!!props.profile.status}
          onChange={(on) => change({ status: on ? { emoji: "", text: "" } : undefined })}
        />
      </label>
      <Show when={props.profile.status}>
        {(status) => (
          <div class="disclosure-end">
            <input
              class="text-field profile-emoji"
              onInput={(event) =>
                change({ status: { ...status(), emoji: event.currentTarget.value } })
              }
              placeholder=":emoji:"
              type="text"
              value={status().emoji}
            />
            <input
              class="text-field"
              onInput={(event) =>
                change({ status: { ...status(), text: event.currentTarget.value } })
              }
              placeholder="Status"
              type="text"
              value={status().text}
            />
          </div>
        )}
      </Show>
      <LevelOverrides
        onChange={(overrides) => change({ overrides })}
        overrides={props.profile.overrides}
      />
      <Show when={focus.distractions().length}>
        <div class="disclosure-label">Hide while active</div>
        <For each={focus.distractions()}>
          {(item) => (
            <label class="disclosure-field">
              {item.label}
              <Switch
                checked={props.profile.distractions.includes(item.id)}
                onChange={() =>
                  change({ distractions: toggle(props.profile.distractions, item.id) })
                }
              />
            </label>
          )}
        </For>
      </Show>
      <ScheduleFields
        onChange={(schedule) => change({ schedule })}
        schedule={props.profile.schedule}
      />
      <Button
        class="disclosure-action"
        onClick={() => focus.removeProfile(props.profile.id)}
        size="sm"
        variant="danger"
      >
        Delete profile
      </Button>
    </>
  );
}
