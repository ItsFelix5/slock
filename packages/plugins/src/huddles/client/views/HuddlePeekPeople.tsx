import type { UserId } from "@slock/types";
import { Avatar } from "@slock/ui";
import { For, Show } from "solid-js";
import { knownUsers } from "./people";

const MAX_PEOPLE = 6;

export default function HuddlePeekPeople(props: { ids: UserId[] }) {
  const hidden = () => props.ids.length - MAX_PEOPLE;
  return (
    <ul class="huddle-peek-people flex-col">
      <For each={knownUsers(props.ids).slice(0, MAX_PEOPLE)}>
        {(user) => (
          <li class="flex-align-center gap-sm">
            <Avatar size="small" user={user} />
            <span class="truncate text-sm">{user.name}</span>
          </li>
        )}
      </For>
      <Show when={hidden() > 0}>
        <li class="meta-dim">+{hidden()} more</li>
      </Show>
    </ul>
  );
}
