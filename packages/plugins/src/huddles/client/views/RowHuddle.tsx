import { service } from "@slock/core/solid";
import type { HomeRowEndProps } from "@slock/plugins/home/client/api";
import { AvatarStack, Icon } from "@slock/ui";
import { Show } from "solid-js";
import { knownUsers } from "./people";
import "./RowHuddle.css";

const huddles = service("huddles");

export default function RowHuddle(props: HomeRowEndProps) {
  return (
    <Show when={huddles.rooms.in(props.id)}>
      {(huddle) => (
        <span class="sidebar-row-huddle flex-align-center text-xs">
          <AvatarStack max={1} size="tiny" users={knownUsers(huddle().participantIds)} />
          <Icon name="headphones-filled" size={12} />
          {huddle().participantIds.length}
        </span>
      )}
    </Show>
  );
}
