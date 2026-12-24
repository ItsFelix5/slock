import { toLocalInputValue } from "@slock/core";
import { service } from "@slock/core/solid";
import type { SavedTarget } from "@slock/plugins/later/client/api";
import { Button, Menu, MenuItem } from "@slock/ui";
import { createSignal, For, Show } from "solid-js";
import { dateDueFromInput, nextHourInputValue, REMINDER_OPTIONS } from "../times";

const later = service("later");
const env = service("env");

const isFuture = (dateDue: number | null): dateDue is number =>
  dateDue !== null && dateDue > Math.floor(env.now() / 1000);

export default function RemindMenu(props: {
  close: () => void;
  onRemind?: () => void;
  target: SavedTarget;
}) {
  const [open, setOpen] = createSignal(false);
  const [customTime, setCustomTime] = createSignal(nextHourInputValue(new Date(env.now())));
  const customDateDue = () => dateDueFromInput(customTime());
  const savedMessage = () => ("channelId" in props.target ? props.target : undefined);

  const remind = (dateDue: number) => {
    setOpen(false);
    props.close();
    void later.setReminder(props.target, dateDue);
    props.onRemind?.();
  };
  const remindAtCustomTime = (event: SubmitEvent) => {
    event.preventDefault();
    const dateDue = customDateDue();
    if (isFuture(dateDue)) remind(dateDue);
  };

  return (
    <Menu
      class="message-more-item-wrap"
      onClose={() => setOpen(false)}
      open={open()}
      panelClass="menu-panel message-more-submenu"
      placement="left"
      trigger={
        <MenuItem icon="clock" onClick={() => setOpen(!open())}>
          Remind me
        </MenuItem>
      }
    >
      <For each={REMINDER_OPTIONS}>
        {(option) => (
          <MenuItem onClick={() => remind(option.dateDue(new Date(env.now())))}>
            {option.label}
          </MenuItem>
        )}
      </For>
      <form class="custom-reminder-time" onSubmit={remindAtCustomTime}>
        <input
          class="text-field"
          id="custom-reminder-time"
          min={toLocalInputValue(env.now())}
          onInput={(event) => setCustomTime(event.currentTarget.value)}
          required
          type="datetime-local"
          value={customTime()}
        />
        <Button disabled={!isFuture(customDateDue())} size="sm" type="submit" variant="primary">
          Set reminder
        </Button>
      </form>
      <Show when={later.reminderDue(props.target) ? savedMessage() : undefined}>
        {(target) => (
          <MenuItem
            onClick={() => {
              setOpen(false);
              props.close();
              void later.clearReminder(target().channelId, target().ts);
            }}
          >
            Clear reminder
          </MenuItem>
        )}
      </Show>
    </Menu>
  );
}
