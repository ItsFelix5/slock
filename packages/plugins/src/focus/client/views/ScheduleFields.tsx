import { SegmentedControl, Switch } from "@slock/ui";
import { For, Show } from "solid-js";
import type { Schedule } from "../profiles";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const NEW_SCHEDULE: Schedule = { days: [1, 2, 3, 4, 5], end: "17:00", start: "09:00" };

export default function ScheduleFields(props: {
  onChange: (schedule: Schedule | undefined) => void;
  schedule?: Schedule;
}) {
  const patch = (current: Schedule, change: Partial<Schedule>) =>
    props.onChange({ ...current, ...change });
  const toggleDay = (current: Schedule, day: number) =>
    patch(current, {
      days: current.days.includes(day)
        ? current.days.filter((other) => other !== day)
        : [...current.days, day],
    });

  return (
    <>
      <label class="disclosure-field">
        Start on a schedule
        <Switch
          checked={!!props.schedule}
          onChange={(on) => props.onChange(on ? NEW_SCHEDULE : undefined)}
        />
      </label>
      <Show when={props.schedule}>
        {(current) => (
          <>
            <SegmentedControl class="disclosure-action">
              <For each={DAYS}>
                {(label, day) => (
                  <button
                    class={["segmented-control-btn", { active: current().days.includes(day()) }]}
                    onClick={() => toggleDay(current(), day())}
                    type="button"
                  >
                    {label}
                  </button>
                )}
              </For>
            </SegmentedControl>
            <div class="disclosure-end">
              <input
                class="text-field"
                onInput={(event) => patch(current(), { start: event.currentTarget.value })}
                type="time"
                value={current().start}
              />
              <input
                class="text-field"
                onInput={(event) => patch(current(), { end: event.currentTarget.value })}
                type="time"
                value={current().end}
              />
            </div>
            <span class="disclosure-empty">Starts only while Slock is open</span>
          </>
        )}
      </Show>
    </>
  );
}
