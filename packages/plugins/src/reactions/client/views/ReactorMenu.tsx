import { service } from "@slock/core/solid";
import type { Reaction } from "@slock/types";
import { Avatar, ContextMenu, MenuItem, type useContextMenu } from "@slock/ui";
import { For } from "solid-js";
import { reactorUser } from "../api/reactors";

const feedback = service("feedback");

const usersStore = service("users");

export default function ReactorMenu(props: {
  feedbackKey?: string;
  menu: ReturnType<typeof useContextMenu>;
  reaction: Reaction;
}) {
  const copy = async (text: string) => {
    props.menu.close();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (props.feedbackKey) feedback.flash(props.feedbackKey, "Couldn't copy.", "error");
    }
  };

  return (
    <ContextMenu
      onClose={props.menu.close}
      open={props.menu.isOpen()}
      x={props.menu.x()}
      y={props.menu.y()}
    >
      <MenuItem
        icon="copy"
        onClick={() => copy(props.reaction.users.map((id) => `<@${id}>`).join(" "))}
      >
        Copy reactors
      </MenuItem>
      <MenuItem icon="copy" onClick={() => copy(`:${props.reaction.name}:`)}>
        Copy :{props.reaction.name}:
      </MenuItem>
      <For each={props.reaction.users}>
        {(id) => (
          <MenuItem
            leading={<Avatar size="tiny" user={reactorUser(id)} />}
            onClick={() => {
              props.menu.close();
              usersStore.openUserProfile(id);
            }}
          >
            {reactorUser(id).name || id}
          </MenuItem>
        )}
      </For>
    </ContextMenu>
  );
}
