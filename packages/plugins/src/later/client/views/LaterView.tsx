import { service } from "@slock/core/solid";
import { Button, initRovingTabIndexDefault } from "@slock/ui";
import { For, Match, onSettled, Switch } from "solid-js";
import { isSavedMessage } from "../savedItems";
import LaterItem from "./LaterItem";
import LaterReminder from "./LaterReminder";
import "./LaterView.css";

const later = service("later");

export default function LaterView() {
  onSettled(() => {
    void later.ensureLaterLoaded();
  });
  let listRef: HTMLDivElement | undefined;
  initRovingTabIndexDefault(() => listRef, later.laterItems);

  return (
    <div class="later-view sidebar-view-panel" ref={listRef}>
      <Switch>
        <Match when={later.laterLoading()}>
          <div class="later-empty empty-state">Loading saved items…</div>
        </Match>
        <Match when={later.laterLoadFailed()}>
          <div class="later-load-error empty-state flex-col">
            <span>Couldn't load saved items.</span>
            <Button onClick={later.ensureLaterLoaded} size="sm">
              Try again
            </Button>
          </div>
        </Match>
        <Match when={later.laterItems().length > 0}>
          <For each={later.laterItems()}>
            {(item) =>
              isSavedMessage(item) ? <LaterItem item={item} /> : <LaterReminder reminder={item} />
            }
          </For>
        </Match>
        <Match when>
          <div class="later-empty empty-state">Nothing saved for later.</div>
        </Match>
      </Switch>
    </div>
  );
}
