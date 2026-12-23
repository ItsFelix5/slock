import { EmojiText, Mrkdwn, safeUrl } from "@slock/blockkit";
import { formatDayTime } from "@slock/core";
import { service } from "@slock/core/solid";
import AttachmentIcon from "@slock/plugins/message-media/client/api/AttachmentIcon";
import {
  attachmentHref,
  attachmentSource,
  hasPlayer,
} from "@slock/plugins/message-media/client/api/attachmentSource";
import { resolveAttachmentAuthor } from "@slock/plugins/messages/client/api/messageAuthor";
import MessagePreviewText from "@slock/plugins/messages/client/api/preview/MessagePreviewText";
import {
  attachmentContent,
  previewImages,
} from "@slock/plugins/messages/client/api/preview/previewContent";
import type { Attachment } from "@slock/types";
import { Avatar, HideBrokenImage, Icon, ImageUnavailable } from "@slock/ui";
import { Show } from "solid-js";
import type { LinkPreview } from "../../lib/linkPreviews";
import ComposerCard from "./ComposerCard";

const users = service("users");
const titles = service("titles");
const env = service("env");

function MessageDetails(props: { attachment: Attachment }) {
  const a = props.attachment;
  const author = () => resolveAttachmentAuthor(a, users.userById);
  const meta = () =>
    [a.channelId && titles.label(a.channelId), a.ts && formatDayTime(a.ts, env.now())]
      .filter(Boolean)
      .join(" · ");
  return (
    <>
      <span class="composer-card-source flex-align-center">
        <Avatar size="tiny" user={author()} />
        <span class="composer-card-author truncate">{author().name}</span>
        <span class="text-dim truncate">{meta()}</span>
      </span>
      <span class="composer-card-body truncate-lines">
        <MessagePreviewText {...attachmentContent(a)} inline />
      </span>
    </>
  );
}

function PageDetails(props: { attachment: Attachment; url: string }) {
  const a = props.attachment;
  const source = [attachmentSource(a), a.authorName].filter(Boolean).join(" · ");
  const title = a.title || (a.text ? undefined : a.fallback || props.url);
  return (
    <>
      <Show when={source}>
        <span class="composer-card-source flex-align-center">
          <AttachmentIcon src={a.serviceIcon ?? a.authorIcon} />
          <span class="truncate">
            <EmojiText text={source} />
          </span>
        </span>
      </Show>
      <Show when={title}>
        {(text) => (
          <span class="composer-card-title truncate">
            <Mrkdwn inline text={text()} />
          </span>
        )}
      </Show>
      <Show when={a.text}>
        {(text) => (
          <span class="composer-card-body truncate-lines">
            <Mrkdwn inline text={text()} />
          </span>
        )}
      </Show>
    </>
  );
}

export default function LinkCard(props: {
  disabled: boolean;
  onRemove: () => void;
  preview: LinkPreview;
}) {
  const { attachment, url } = props.preview;
  const [image] = previewImages(attachmentContent(attachment));
  return (
    <ComposerCard class="composer-card-link" disabled={props.disabled} onRemove={props.onRemove}>
      <a
        href={attachmentHref(attachment) ?? safeUrl(url)}
        rel="noopener noreferrer"
        target="_blank"
      >
        <Show when={image}>
          {(shown) => (
            <span class="composer-card-thumb flex-center">
              <HideBrokenImage
                alt=""
                class="fill"
                fallback={<ImageUnavailable compact />}
                src={shown().src}
              />
              <Show when={hasPlayer(attachment)}>
                <span class="composer-card-play flex-center">
                  <Icon name="play-filled" size={14} />
                </span>
              </Show>
            </span>
          )}
        </Show>
        <span class="composer-card-details flex-col">
          {attachment.isMessageUnfurl ? (
            <MessageDetails attachment={attachment} />
          ) : (
            <PageDetails attachment={attachment} url={url} />
          )}
        </span>
      </a>
    </ComposerCard>
  );
}
