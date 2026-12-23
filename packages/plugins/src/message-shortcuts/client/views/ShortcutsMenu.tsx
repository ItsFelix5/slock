import type { MessageMenuProps } from "@slock/plugins/messages/client/api";
import { defineQuery } from "@slock/plugins/query/client/api";
import type { MessageShortcut } from "@slock/types";
import { fuzzySearch, Icon, imageSrc, Menu, MenuItem } from "@slock/ui";
import { createMemo, createSignal, For, Show } from "solid-js";
import { fetchMessageShortcuts } from "../requests";
import { runShortcut } from "../runShortcut";

const messageShortcuts = defineQuery<null, MessageShortcut[]>({
  load: (_, { signal }) => fetchMessageShortcuts(signal),
  name: "messageShortcuts",
});

export default function ShortcutsMenu(props: MessageMenuProps) {
  let listRef: HTMLDivElement | undefined;
  const shortcuts = messageShortcuts.state(() => null);
  const [open, setOpen] = createSignal(false);
  const [search, setSearch] = createSignal("");

  const filtered = createMemo(() => {
    const all: MessageShortcut[] = shortcuts().data ?? [];
    const text = search().trim();
    if (!text) return all;
    return fuzzySearch(all, { altText: (s) => s.appName, query: text, text: (s) => s.name });
  });
  const close = () => {
    setOpen(false);
    setSearch("");
  };
  const toggle = () => (open() ? close() : setOpen(true));
  const run = (shortcut: MessageShortcut) => {
    close();
    props.close();
    void runShortcut(props.channelId, props.msg.ts, shortcut);
  };
  const runFirst = (event: SubmitEvent) => {
    event.preventDefault();
    listRef?.querySelector("button")?.click();
  };

  return (
    <>
      <Show when={shortcuts().refreshing}>
        <div aria-live="polite" class="menu-item disabled">
          <Icon name="apps" size={15} />
          Loading shortcuts…
        </div>
      </Show>
      <Show when={shortcuts().error}>
        <MenuItem
          icon="refresh"
          onClick={() => void messageShortcuts.refresh(null).catch(() => {})}
        >
          Retry
        </MenuItem>
      </Show>
      <Show when={shortcuts().data?.length}>
        <Menu
          class="message-more-item-wrap"
          onClose={close}
          open={open()}
          panelClass="menu-panel message-shortcuts-menu"
          placement="left"
          trigger={
            <MenuItem icon="apps" onClick={toggle}>
              Message shortcuts
            </MenuItem>
          }
        >
          <form class="flex-col" onSubmit={runFirst}>
            <input
              autofocus
              class="text-field"
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Search shortcuts"
              type="text"
              value={search()}
            />
          </form>
          <div class="message-shortcuts-list flex-col" ref={listRef}>
            <For
              each={filtered()}
              fallback={<div class="message-shortcuts-empty">No matching shortcuts</div>}
            >
              {(shortcut) => (
                <MenuItem
                  leading={
                    <Show fallback={<Icon name="apps" size={15} />} when={shortcut.icon}>
                      {(icon) => <img alt="" class="menu-item-app-icon" src={imageSrc(icon())} />}
                    </Show>
                  }
                  onClick={() => run(shortcut)}
                >
                  {shortcut.name}
                </MenuItem>
              )}
            </For>
          </div>
        </Menu>
      </Show>
    </>
  );
}
