import { getHost } from "@slock/core/solid";
import { isHiddenSubtype } from "@slock/slack";
import type { Message } from "@slock/types";
import { type Component, Show } from "solid-js";

export const retainsDeleted = (msg: Message) =>
  !isHiddenSubtype(msg.subtype) &&
  getHost()
    .items("messages.retain")
    .some((retain) => retain(msg));

export const isReadable = (msg: Message) => !msg.deleted || retainsDeleted(msg);

export const deletedThreadSize = (msg: Message) =>
  msg.deleted && !msg.replyCount ? (msg.deletedReplies ?? []).filter(retainsDeleted).length : 0;

export const hasReplies = (msg: Message) => !!msg.replyCount || deletedThreadSize(msg) > 0;

export const isShown = (msg: Message) => isReadable(msg) || hasReplies(msg);

export const isMergeableDeleted = (msg: Message) =>
  !!msg.deleted && !hasReplies(msg) && retainsDeleted(msg);

export function liveOnly<P extends { msg: Message }>(Inner: Component<P>): Component<P> {
  return (props) => (
    <Show when={!props.msg.deleted}>
      <Inner {...props} />
    </Show>
  );
}
