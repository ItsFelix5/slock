import { service } from "@slock/core/solid";
import type { User, UserId } from "@slock/types";
import { Show } from "solid-js";
import AuthorHoverCard from "../../api/AuthorHoverCard";
import { MessageAvatarButton } from "../MessageAvatarButton";

const usersStore = service("users");

export default function MessageRowAvatar(props: {
  avatarUrl: string | undefined;
  displayName: string;
  fallbackUserId: UserId | undefined;
  focused: boolean;
  profileUserId: UserId | undefined;
  user: User | undefined;
}) {
  return (
    <Show
      fallback={
        <MessageAvatarButton
          color={props.user?.avatarColor}
          deactivated={props.user?.deactivated}
          name={props.displayName}
          onClick={() => {}}
          src={props.avatarUrl}
          tabbable={props.focused}
          userId={props.fallbackUserId}
        />
      }
      when={props.profileUserId}
    >
      {(userId) => (
        <AuthorHoverCard userId={userId()}>
          <MessageAvatarButton
            color={props.user?.avatarColor}
            deactivated={props.user?.deactivated}
            name={props.displayName}
            onClick={() => usersStore.openUserProfile(userId())}
            src={props.avatarUrl}
            tabbable={props.focused}
            userId={userId()}
          />
        </AuthorHoverCard>
      )}
    </Show>
  );
}
