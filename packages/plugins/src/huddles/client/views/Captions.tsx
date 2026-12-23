import { service } from "@slock/core/solid";
import { createClock } from "@slock/ui";
import { For, Show } from "solid-js";
import { userName } from "./people";
import "./Captions.css";

const huddles = service("huddles");

const SHOWN_LINES = 3;
const SHOWN_MS = 8000;
const TICK_MS = 1000;

export default function Captions() {
  const now = createClock(TICK_MS);
  const lines = () =>
    (huddles.call.captions() ?? [])
      .filter((line) => now() - line.at < SHOWN_MS)
      .slice(-SHOWN_LINES);
  return (
    <div class="huddle-captions flex-col gap-xs">
      <Show
        fallback={<p class="huddle-caption text-dim">Captions are on</p>}
        when={lines().length > 0}
      >
        <For each={lines()} keyed={false}>
          {(line) => (
            <p class="huddle-caption">
              <span class="font-bold">{userName(line().userId)}</span> {line().text}
            </p>
          )}
        </For>
      </Show>
    </div>
  );
}
