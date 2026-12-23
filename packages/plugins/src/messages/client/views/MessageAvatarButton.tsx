import { Avatar, DEFAULT_AVATAR_COLOR } from "@slock/ui";

export function MessageAvatarButton(props: {
  color?: string;
  deactivated?: boolean;
  name: string;
  src?: string;
  userId: string | undefined;
  onClick: () => void;
  tabbable?: boolean;
}) {
  return (
    <button
      aria-label={`View ${props.name}`}
      class="message-avatar-button btn-reset flex-center"
      onClick={props.onClick}
      tabindex={props.tabbable === false ? -1 : undefined}
      type="button"
    >
      <Avatar
        size="message"
        user={{
          avatarColor: props.color ?? DEFAULT_AVATAR_COLOR,
          avatarUrl: props.src,
          deactivated: props.deactivated,
          id: props.userId ?? props.name,
          name: props.name,
        }}
      />
    </button>
  );
}
