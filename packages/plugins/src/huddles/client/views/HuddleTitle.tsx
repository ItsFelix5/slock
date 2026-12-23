import { service } from "@slock/core/solid";
import type { ChannelId } from "@slock/types";
import { createClock, formatDuration } from "@slock/ui";
import { createSignal, Show } from "solid-js";
import { statusLabel } from "./status";

const huddles = service("huddles");
const titles = service("titles");

const MAX_TOPIC = 250;

export default function HuddleTitle(props: { channelId: ChannelId }) {
  const now = createClock(1000);
  const [editing, setEditing] = createSignal(false);
  const huddle = () => huddles.rooms.in(props.channelId) ?? huddles.call.active()?.joined?.huddle;
  const title = () => huddle()?.topic || titles.label(props.channelId);
  const save = (topic: string) => {
    const room = huddle();
    setEditing(false);
    if (room && topic && topic !== room.topic) void huddles.rename(room.id, topic);
  };
  return (
    <div class="huddle-title flex-align-center gap-sm">
      <Show
        fallback={
          <button
            class="huddle-title-btn btn-reset truncate title-sm"
            onClick={() => setEditing(true)}
            type="button"
          >
            {title()}
          </button>
        }
        when={editing()}
      >
        <form
          class="grow"
          onSubmit={(event) => {
            event.preventDefault();
            const topic = new FormData(event.currentTarget).get("topic");
            save(String(topic).trim());
          }}
        >
          <input
            autofocus
            class="text-field"
            maxlength={MAX_TOPIC}
            name="topic"
            onBlur={() => setEditing(false)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              setEditing(false);
            }}
            placeholder="What's this huddle about?"
            ref={(input) => queueMicrotask(() => input.focus())}
            value={huddle()?.topic ?? ""}
          />
        </form>
      </Show>
      <Show
        fallback={
          <Show when={huddle()?.startedAt}>
            {(startedAt) => (
              <span class="meta-dim tabular-nums">
                {formatDuration((now() - startedAt()) / 1000)}
              </span>
            )}
          </Show>
        }
        when={statusLabel(huddles.call)}
      >
        {(status) => <span class="meta-dim">{status()}</span>}
      </Show>
    </div>
  );
}
