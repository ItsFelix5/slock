import { service } from "@slock/core/solid";
import { Avatar, Button, InlineFeedback } from "@slock/ui";
import { For, Show } from "solid-js";
import { FEEDBACK_KEY } from "../huddles";
import { userName } from "./people";
import "./Ring.css";

const feedback = service("feedback");
const huddles = service("huddles");
const titles = service("titles");
const users = service("users");

export default function Ring() {
  return (
    <div class="huddle-rings flex-col gap-sm">
      <InlineFeedback
        class="huddle-notice surface-popover"
        feedback={feedback.get(FEEDBACK_KEY)}
        priority={1}
      />
      <For each={huddles.invites.invites()}>
        {(invite) => (
          <div class="huddle-ring surface-popover flex-align-center gap-md" role="alertdialog">
            <Show when={invite.senderId && users.userById(invite.senderId)}>
              {(sender) => <Avatar size="medium" user={sender()} />}
            </Show>
            <div class="flex-col grow">
              <span class="truncate title-sm">
                {invite.senderId ? userName(invite.senderId) : titles.label(invite.channelId)}
              </span>
              <span class="meta-dim">Huddle</span>
            </div>
            <Button onClick={() => void huddles.decline(invite)} variant="danger">
              Decline
            </Button>
            <Button onClick={() => void huddles.enter(invite.channelId)} variant="primary">
              Join
            </Button>
          </div>
        )}
      </For>
    </div>
  );
}
