import type { Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import type { MessageBodyProps } from "@slock/plugins/messages/client/api";
import { definePluginSettings } from "@slock/plugins/plugins/client/api";
import { useShortcut } from "@slock/ui";
import { Show } from "solid-js";
import MessageAttachmentList from "./api/MessageAttachmentList";
import MessageFiles from "./api/MessageFiles";
import PendingFiles from "./views/PendingFiles";

const messageFocus = service("messages.focus");

const setup: Setup = (ctx) => {
  const setting = definePluginSettings(ctx, {
    linkPreviews: { default: true, label: "Link previews" },
  });
  const linkPreviews = setting("linkPreviews");

  function MediaBody(props: MessageBodyProps) {
    const attachments = () =>
      props.attachments?.filter(
        (a) =>
          !(props.isEditing && a.id !== undefined) &&
          (linkPreviews() || !a.fromUrl || a.isMessageUnfurl),
      );
    return (
      <>
        <Show when={!props.isEditing && props.msg.files?.length ? props.msg.files : undefined}>
          {(files) => <MessageFiles files={files()} />}
        </Show>
        <Show when={props.msg.pendingFiles?.length ? props.msg.pendingFiles : undefined}>
          {(files) => <PendingFiles files={files()} />}
        </Show>
        <MessageAttachmentList
          attachments={attachments()}
          channelId={props.channelId}
          msg={props.msg}
        />
      </>
    );
  }

  ctx.add("messages.body", MediaBody, { order: 10 });
  useShortcut({
    combo: { key: "o" },
    enabled: () => messageFocus.active()?.focusedTs() != null,
    group: "Message actions",
    handler: ({ target }) => {
      const row = target instanceof Element ? target.closest("[data-message-ts]") : null;
      const opener =
        row?.querySelector<HTMLElement>(".zoomable-image-trigger, video, .audio-file-play") ??
        row?.querySelector<HTMLElement>("a[data-link-url]");
      opener?.click();
    },
    id: "messages.open",
    label: "Open media or link",
    scope: "messages",
  });
};

export default setup;
