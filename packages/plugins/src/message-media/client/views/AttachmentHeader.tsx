import { EmojiText, Mrkdwn } from "@slock/blockkit";
import type { Attachment } from "@slock/types";
import { Show } from "solid-js";
import AttachmentIcon from "../api/AttachmentIcon";
import { attachmentHref, attachmentSource, attachmentUrl } from "../api/attachmentSource";
import AttachmentLink from "./AttachmentLink";

export default function AttachmentHeader(props: { attachment: Attachment }) {
  const a = props.attachment;
  const source = attachmentSource(a);
  const authorLink = attachmentUrl(a.authorLink);
  return (
    <Show when={source || a.authorName}>
      <div class="attachment-header flex-align-center">
        <Show when={source}>
          <AttachmentIcon src={a.serviceIcon} />
          <AttachmentLink class="attachment-source truncate" href={attachmentHref(a)}>
            {source}
          </AttachmentLink>
        </Show>
        <Show when={source && a.authorName}>
          <span>·</span>
        </Show>
        <Show when={a.authorName}>
          {(name) => (
            <>
              <AttachmentIcon src={a.authorIcon} />
              <AttachmentLink class="attachment-author truncate" href={authorLink}>
                {authorLink ? <EmojiText text={name()} /> : <Mrkdwn text={name()} />}
              </AttachmentLink>
              <Show when={a.authorSubname}>
                <span class="truncate">{a.authorSubname}</span>
              </Show>
            </>
          )}
        </Show>
      </div>
    </Show>
  );
}
