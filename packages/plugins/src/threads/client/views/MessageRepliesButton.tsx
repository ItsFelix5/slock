import { formatDayTime } from "@slock/core";
import { service } from "@slock/core/solid";
import { deletedThreadSize } from "@slock/plugins/messages/client/api/deletedMessages";
import type { OpenThreadHandler } from "@slock/plugins/messages/client/api/messageFocus";
import { formatInteractorNames } from "@slock/plugins/users/client/api";
import type { ChannelId, Message } from "@slock/types";
import { AvatarStack, Icon, Tooltip, TypingIndicator } from "@slock/ui";
import { Show } from "solid-js";

const unreadStore = service("unread");
const usersStore = service("users");
const typingStore = service("typing");
const env = service("env");

export default function MessageRepliesButton(props: {
  channelId: ChannelId;
  msg: Message;
  onOpenThread: OpenThreadHandler;
}) {
  const label = () => {
    const deleted = deletedThreadSize(props.msg);
    const count = deleted || props.msg.replyCount;
    return `${count} ${deleted ? "deleted " : ""}${count === 1 ? "reply" : "replies"}`;
  };
  return (
    <button
      class="message-replies btn-reset flex-align-center icon-shift"
      onClick={(e) => props.onOpenThread(props.msg.ts, { pinned: e.shiftKey })}
      type="button"
    >
      <Show
        fallback={<Icon name="threads" size={14} />}
        when={props.msg.replyUsers?.length ? props.msg.replyUsers : undefined}
      >
        {(users) => (
          <Tooltip
            content={formatInteractorNames(
              users(),
              usersStore.currentUserId(),
              usersStore.userById,
            )}
          >
            <AvatarStack
              users={users()
                .map((id) => usersStore.userById(id))
                .filter((u) => u !== undefined)}
              max={5}
              total={props.msg.replyUsersCount}
            />
          </Tooltip>
        )}
      </Show>
      <Show when={unreadStore.isThreadUnread(props.msg)}>
        <span class="message-replies-unread" />
      </Show>
      <span class="message-replies-count">{label()}</span>
      <Show when={props.msg.latestReply}>
        {(latest) => (
          <span class="message-replies-last truncate">
            Last reply {formatDayTime(latest(), env.now())}
          </span>
        )}
      </Show>
      <TypingIndicator
        inline
        users={typingStore.typingUsersInThread(props.channelId, props.msg.ts)}
      />
    </button>
  );
}
