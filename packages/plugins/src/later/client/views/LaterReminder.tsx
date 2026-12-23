import { EmojiText, formatSlackDateTokens } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import type { SavedReminder } from "@slock/types";
import { Icon, IconButton, InlineFeedback } from "@slock/ui";
import { Show } from "solid-js";

const feedback = service("feedback");
const later = service("later");
const env = service("env");

export default function LaterReminder(props: { reminder: SavedReminder }) {
  return (
    <div class="later-item later-reminder flex-align-center">
      <Icon name="reminder" size={16} />
      <div class="grow">
        <div class="later-reminder-text">
          <EmojiText text={props.reminder.text || "Reminder"} />
        </div>
        <Show when={props.reminder.dateDue}>
          {(due) => (
            <div class="text-dim text-xs">
              {formatSlackDateTokens("{date_short_pretty} at {time}", due(), env.now())}
            </div>
          )}
        </Show>
      </div>
      <IconButton
        class="later-remove"
        data-nav-row
        disabled={later.isReminderPending(props.reminder.id)}
        icon="check"
        onClick={() => later.completeReminder(props.reminder.id)}
        tabindex={-1}
      />
      <InlineFeedback
        class="later-feedback truncate"
        feedback={feedback.get(props.reminder.id)}
        priority={2}
      />
    </div>
  );
}
