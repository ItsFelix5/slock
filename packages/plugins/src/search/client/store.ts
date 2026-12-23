import type { ChannelId } from "@slock/types";
import { createSignal } from "solid-js";
import { buildSearchQuery, MESSAGE_INPUTS, type SearchInputs } from "./searchQuery";

export function createSearchStore(deps: { showScreen: () => void }) {
  let saved = MESSAGE_INPUTS;
  const [revision, setRevision] = createSignal(0);
  const [opened, setOpened] = createSignal({ count: 0, selectAll: true });

  return {
    opened,
    openSearch(query: string, options: { inChannelId?: ChannelId } = {}) {
      const built = buildSearchQuery(query, options.inChannelId);
      if (built) {
        saved = { ...saved, query: built };
        setRevision((current) => current + 1);
      }
      setOpened(({ count }) => ({ count: count + 1, selectAll: !built }));
      deps.showScreen();
    },
    revision,
    save(next: SearchInputs) {
      saved = next;
    },
    saved: () => saved,
  };
}
