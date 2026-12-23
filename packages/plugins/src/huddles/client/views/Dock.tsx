import { service } from "@slock/core/solid";
import { IconButton } from "@slock/ui";
import { Show } from "solid-js";
import { MicrophoneButton } from "./Controls";
import { userName } from "./people";
import { statusLabel } from "./status";
import "./Dock.css";

const huddles = service("huddles");
const titles = service("titles");

export default function Dock() {
  const { call } = huddles;
  const subtitle = () => {
    const status = statusLabel(call);
    if (status) return status;
    const speaking = call.people().filter((person) => person.speaking);
    if (speaking.length > 0) return speaking.map((person) => userName(person.userId)).join(", ");
    const count = call.people().length;
    return count > 1 ? `${count} people` : "Just you";
  };
  return (
    <Show when={call.active()}>
      {(active) => (
        <div class="huddle-dock flex-align-center gap-xs">
          <button
            class="huddle-dock-title btn-reset flex-col grow"
            onClick={() => huddles.openPane(active().channelId)}
            type="button"
          >
            <span class="truncate title-sm">{titles.label(active().channelId)}</span>
            <span class="truncate meta-dim">{subtitle()}</span>
          </button>
          <MicrophoneButton size="md" />
          <IconButton class="danger" icon="call-down" onClick={huddles.leave} size="md" />
        </div>
      )}
    </Show>
  );
}
