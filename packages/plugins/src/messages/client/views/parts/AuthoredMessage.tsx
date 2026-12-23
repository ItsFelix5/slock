import { service } from "@slock/core/solid";
import type { ChannelId, Message, Ts } from "@slock/types";
import type { JSX } from "@solidjs/web";
import { createMemo, Show } from "solid-js";
import {
  resolveAuthorAvatarUrl,
  resolveAuthorDisplayName,
  resolveProfileUserId,
} from "../../api/messageAuthor";
import type { OpenThreadHandler } from "../../api/messageFocus";
import type { MessageContent } from "../../lib/messageRenderState";
import MessageMeta from "../MessageMeta";
import MessageRowAvatar from "./MessageRowAvatar";
import MessageRowBody from "./MessageRowBody";

const usersStore = service("users");

export default function AuthoredMessage(props: {
  msg: Message;
  channelId: ChannelId;
  content: MessageContent;
  showMeta: boolean;
  isEditing: boolean;
  focused: boolean;
  threadTs?: Ts;
  onOpenThread?: OpenThreadHandler;
  onStopEdit?: () => void;
  children?: JSX.Element;
}) {
  const profileUserId = () => resolveProfileUserId(props.msg);
  const user = createMemo(() => {
    const id = profileUserId();
    return id ? usersStore.userById(id) : undefined;
  });
  const displayName = () => resolveAuthorDisplayName(props.msg, user()?.name, "Unknown");
  return (
    <>
      <Show fallback={<div class="message-avatar-spacer" />} when={props.showMeta}>
        <MessageRowAvatar
          avatarUrl={resolveAuthorAvatarUrl(props.msg, user()?.avatarUrl)}
          displayName={displayName()}
          fallbackUserId={props.msg.userId}
          focused={props.focused}
          profileUserId={profileUserId()}
          user={user()}
        />
      </Show>
      <div class="message-body">
        <Show when={props.showMeta}>
          <MessageMeta
            channelId={props.channelId}
            displayName={displayName}
            message={props.msg}
            onOpenUser={() => {
              const id = profileUserId();
              if (id) usersStore.openUserProfile(id);
            }}
            showBroadcastBadge={() => props.content.showBroadcastBadge}
            tabbable={() => props.focused}
            threadTs={props.threadTs}
            user={user}
            userId={profileUserId()}
          />
        </Show>
        <MessageRowBody
          channelId={props.channelId}
          content={props.content}
          isEditing={props.isEditing}
          msg={props.msg}
          onOpenThread={props.onOpenThread}
          onStopEdit={props.onStopEdit}
          threadTs={props.threadTs}
          tz={user()?.tz}
        />
        {props.children}
      </div>
    </>
  );
}
