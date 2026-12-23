import { service } from "@slock/core/solid";
import type { MessageAuthorBadgeProps } from "@slock/plugins/messages/client/api";
import AuthorHoverCard from "@slock/plugins/messages/client/views/parts/AuthorHoverCard";
import { Avatar, DEFAULT_AVATAR_COLOR } from "@slock/ui";
import { Show } from "solid-js";
import { type SenderApp, senderApp } from "../senderApp";
import "./AppSenderBadge.css";

const usersStore = service("users");

function BadgeFace(props: { app: SenderApp; avatarUrl: string | undefined }) {
  return (
    <>
      <Show when={props.avatarUrl}>
        {(url) => (
          <Avatar
            size="tiny"
            user={{
              avatarColor: DEFAULT_AVATAR_COLOR,
              avatarUrl: url(),
              id: props.app.profileId ?? "app",
              name: "App",
            }}
          />
        )}
      </Show>
      APP
    </>
  );
}

function Badge(props: { app: SenderApp; avatarUrl: string | undefined }) {
  return (
    <Show
      fallback={
        <span class="message-bot-badge app-sender-badge">
          <BadgeFace app={props.app} avatarUrl={props.avatarUrl} />
        </span>
      }
      when={props.app.profileId}
    >
      {(profileId) => (
        <AuthorHoverCard userId={profileId()}>
          <button
            class="message-bot-badge app-sender-badge btn-reset"
            onClick={() => usersStore.openUserProfile(profileId())}
            type="button"
          >
            <BadgeFace app={props.app} avatarUrl={props.avatarUrl} />
          </button>
        </AuthorHoverCard>
      )}
    </Show>
  );
}

export default function AppSenderBadge(
  props: MessageAuthorBadgeProps & { showAvatar: boolean; trusted: Set<string> },
) {
  const app = () =>
    senderApp(props.message, props.message.blocks, usersStore.userById, props.trusted);
  const author = () =>
    props.message.userId ? usersStore.userById(props.message.userId) : undefined;
  const avatarUrl = () => {
    const profileId = app()?.profileId;
    const own = profileId ? usersStore.userById(profileId)?.avatarUrl : undefined;
    const url = own ?? props.message.botIcon;
    return props.showAvatar && author()?.isBot === false ? url : undefined;
  };
  return (
    <Show when={!app()?.trusted && app()}>
      {(found) => <Badge app={found()} avatarUrl={avatarUrl()} />}
    </Show>
  );
}
