import { service } from "@slock/core/solid";
import { createEffect, Show } from "solid-js";
import type { SearchQueryInputHandle } from "./SearchQueryInput";
import SearchSurface from "./SearchSurface";

const searchStore = service("search");
const sidebarStore = service("sidebar");

export default function SearchScreen() {
  let input: SearchQueryInputHandle | undefined;
  createEffect(searchStore.opened, ({ selectAll }) => {
    input?.focus(selectAll);
  });
  return (
    <Show keyed when={searchStore.revision() + 1}>
      <SearchSurface
        handle={(handle) => {
          input = handle;
          handle.focus(searchStore.opened().selectAll);
        }}
        initial={searchStore.saved()}
        onChange={searchStore.save}
        onEscape={() => sidebarStore.setNavView("home")}
      />
    </Show>
  );
}
