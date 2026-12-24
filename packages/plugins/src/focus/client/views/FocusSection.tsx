import { service } from "@slock/core/solid";
import { AddRowButton, DisclosureRow, Select } from "@slock/ui";
import { createSignal, For } from "solid-js";
import { DND_PROFILE, DURATIONS, type Profile } from "../profiles";
import ProfileEditor from "./ProfileEditor";

const focus = service("focus");

const LENGTH_OPTIONS = DURATIONS.map(({ label, minutes }) => ({
  label,
  value: String(minutes),
}));

const summary = (profile: Profile) =>
  [
    profile.dnd && "Do not disturb",
    profile.away && "Away",
    profile.status?.text,
    Object.keys(profile.overrides).length > 0 && "Custom levels",
    profile.schedule && "Scheduled",
  ]
    .filter(Boolean)
    .join(", ") || "No changes";

export default function FocusSection() {
  const [open, setOpen] = createSignal<string>();
  const [fresh, setFresh] = createSignal<string>();
  const toggle = (id: string) => {
    setFresh(undefined);
    setOpen(open() === id ? undefined : id);
  };
  const add = () => {
    const id = crypto.randomUUID();
    focus.saveProfile({ ...DND_PROFILE, dnd: false, id, name: "New profile" });
    setFresh(id);
    setOpen(id);
  };

  return (
    <>
      <div class="settings-heading flex-between">
        Focus
        <AddRowButton icon="plus" label="Add profile" onClick={add} />
      </div>
      <div class="settings-section">
        <For
          each={focus.savedProfiles()}
          fallback={<div class="settings-list-empty text-dim text-sm">No profiles yet</div>}
          keyed={false}
        >
          {(profile) => (
            <DisclosureRow
              onToggle={() => toggle(profile().id)}
              open={open() === profile().id}
              summary={summary(profile())}
              title={profile().name.trim() || "Untitled"}
              trailing={
                <Select
                  compact
                  onChange={(minutes) =>
                    focus.saveProfile({ ...profile(), duration: Number(minutes) })
                  }
                  options={LENGTH_OPTIONS}
                  value={String(profile().duration)}
                />
              }
            >
              <ProfileEditor focusName={fresh() === profile().id} profile={profile()} />
            </DisclosureRow>
          )}
        </For>
      </div>
    </>
  );
}
