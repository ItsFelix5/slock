import type { Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import type { HomeRowEndProps } from "@slock/plugins/home/client/api";
import { definePluginSettings } from "@slock/plugins/plugins/client/api";
import { TypingIndicator } from "@slock/ui";
import { Show } from "solid-js";

const typingStore = service("typing");
const conversationsStore = service("conversations");
const prefsStore = service("prefs");
const focusStore = service("focus");

const TYPING = "typing-indicators";

const setup: Setup = (ctx) => {
  const setting = definePluginSettings(ctx, {
    showAvatars: { default: true, label: "Show avatars" },
    showInOpen: { default: true, label: "Show in open channel" },
    showInMuted: { default: false, label: "Show in muted channels" },
  });
  const showAvatars = setting("showAvatars");
  const showInOpen = setting("showInOpen");
  const showInMuted = setting("showInMuted");

  function RowTyping(props: HomeRowEndProps) {
    const users = () => typingStore.typingUsersInChannel(props.id);
    const visible = () =>
      users().length > 0 &&
      (showInOpen() || !conversationsStore.isOpenInAnyPane(props.id, props.kind)) &&
      (showInMuted() || !prefsStore.isChannelMuted(props.id)) &&
      !focusStore.has(TYPING);
    return (
      <Show when={visible()}>
        <TypingIndicator avatars={showAvatars()} dotsOnly inline users={users()} />
      </Show>
    );
  }

  ctx.add("focus.distraction", { id: TYPING, label: "Typing indicators in the sidebar" });
  ctx.add("home.rowEnd", RowTyping);
};

export default setup;
