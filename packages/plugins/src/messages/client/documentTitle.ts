import { service } from "@slock/core/solid";
import { createEffect } from "solid-js";

const viewStore = service("conversations");
const titles = service("titles");
const channels = service("channels");
const dms = service("dms");

// Mentions and unread direct messages, so the window says when something waits.
const waiting = () =>
  [...channels.channels(), ...dms.directMessages()].reduce(
    (total, { mentions }) => total + (mentions ?? 0),
    0,
  );

export function installDocumentTitle() {
  createEffect(
    () => {
      const view = viewStore.activeView();
      const name = (view && titles.label(view.id)) || "slock";
      const count = waiting();
      return count ? `(${count}) ${name}` : name;
    },
    (title) => {
      document.title = title;
    },
  );
}
