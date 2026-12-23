import type { BlockActionContext } from "@slock/blockkit";
import { EmojiText, Mrkdwn } from "@slock/blockkit";
import type { Attachment } from "@slock/types";
import { Clamp } from "@slock/ui";
import { For, Show } from "solid-js";
import { attachmentHref, hasPlayer } from "../api/attachmentSource";
import MessageFiles from "../api/MessageFiles";
import AttachmentBlocks, { ATTACHMENT_LINES } from "./AttachmentBlocks";
import AttachmentImage from "./AttachmentImage";
import AttachmentLink from "./AttachmentLink";
import AttachmentMedia from "./AttachmentMedia";

const LINK_PREVIEW_LINES = 4;

export default function AttachmentContent(props: {
  attachment: Attachment;
  context?: BlockActionContext;
}) {
  const a = props.attachment;
  const titleLink = attachmentHref(a);
  const hasThumb = a.imageIsThumb && !hasPlayer(a);
  const showsMore = () =>
    a.isMessageUnfurl ||
    a.actions?.length ||
    a.title ||
    a.fields?.length ||
    a.imageUrl ||
    hasPlayer(a) ||
    a.files?.length;
  const bodyText = () => a.text || (showsMore() ? undefined : a.fallback);
  const lines = a.fromUrl && !a.isMessageUnfurl ? LINK_PREVIEW_LINES : ATTACHMENT_LINES;
  return (
    <>
      <Show when={a.title || bodyText() || a.blocks?.length || a.fields?.length || hasThumb}>
        <div class="attachment-main">
          <div class="attachment-details grow flex-col">
            <Show when={a.title}>
              {(title) => (
                <AttachmentLink class="attachment-title" href={titleLink}>
                  {titleLink ? <EmojiText text={title()} /> : <Mrkdwn text={title()} />}
                </AttachmentLink>
              )}
            </Show>
            <Show
              fallback={
                <Show when={bodyText()}>
                  {(text) => (
                    <Clamp class="attachment-text" lines={lines}>
                      <Mrkdwn text={text()} />
                    </Clamp>
                  )}
                </Show>
              }
              when={a.blocks?.length ? a.blocks : undefined}
            >
              {(blocks) => <AttachmentBlocks blocks={blocks()} context={props.context} />}
            </Show>
            <Show when={a.fields?.length}>
              <Clamp lines={ATTACHMENT_LINES}>
                <div class="attachment-fields">
                  <For each={a.fields}>
                    {(f) => (
                      <div class={["attachment-field", { short: f.short }]}>
                        <div class="attachment-field-title">
                          <Mrkdwn text={f.title} />
                        </div>
                        <Mrkdwn text={f.value} />
                      </div>
                    )}
                  </For>
                </div>
              </Clamp>
            </Show>
          </div>
          <Show when={hasThumb}>
            <div class="attachment-thumb">
              <AttachmentImage attachment={a} size="thumb" />
            </div>
          </Show>
        </div>
      </Show>
      <AttachmentMedia attachment={a} />
      <Show when={a.files?.length ? a.files : undefined}>
        {(files) => <MessageFiles files={files()} />}
      </Show>
    </>
  );
}
