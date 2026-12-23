import type { Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import type { MessageEditedProps } from "@slock/plugins/messages/client/api";
import { Show } from "solid-js";
import { createLogFilters } from "./filters";
import EditedDiff from "./views/EditedDiff";
import FiltersTab from "./views/FiltersTab";

const setup: Setup = (ctx) => {
  const users = service("users");
  const filters = createLogFilters(() => users.currentUserId());
  ctx.add(
    "messages.retain",
    (msg) =>
      filters.keepDeleted() && msg.metadata?.event_type !== "anchor" && !filters.ignores(msg),
  );
  ctx.add("messages.edited", (props: MessageEditedProps) => (
    <Show
      fallback={<span class="message-edited" />}
      when={filters.keepEdits() && !filters.ignores(props.msg)}
    >
      <EditedDiff msg={props.msg} />
    </Show>
  ));
  ctx.add("messages.patch", (current, patch) =>
    filters.keepEdits() &&
    patch.text !== undefined &&
    patch.text !== current.text &&
    !filters.ignores(current)
      ? { editHistory: [...(current.editHistory ?? []), current.text] }
      : undefined,
  );
  ctx.add("plugins.settings", { plugin: ctx.id, view: () => <FiltersTab filters={filters} /> });
};

export default setup;
