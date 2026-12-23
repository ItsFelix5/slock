import { safeMediaUrl, VideoEmbed } from "@slock/blockkit";
import type { Attachment } from "@slock/types";
import { constrainMediaDimensions, VideoPlayer } from "@slock/ui";
import { Match, Switch } from "solid-js";
import AttachmentImage from "./AttachmentImage";

export default function AttachmentMedia(props: { attachment: Attachment }) {
  const a = props.attachment;
  const videoSize = () => constrainMediaDimensions(a.videoWidth, a.videoHeight, 436, 320, 360, 202);
  const embedSize = () =>
    a.videoWidth && a.videoHeight
      ? constrainMediaDimensions(a.videoWidth, a.videoHeight, 436, 320, 436, 245, true)
      : undefined;
  return (
    <Switch>
      <Match when={a.embedUrl}>
        {(url) => (
          <div class="attachment-embed">
            <VideoEmbed
              height={a.embedHeight}
              size={embedSize()}
              thumbnailUrl={a.imageUrl}
              title={a.title ?? ""}
              url={url()}
            />
          </div>
        )}
      </Match>
      <Match when={safeMediaUrl(a.videoUrl)}>
        {(url) => (
          <VideoPlayer
            ariaLabel={a.title || "Embedded video"}
            class="attachment-video"
            height={videoSize().height}
            openHref={url()}
            poster={a.imageUrl}
            src={url()}
            width={videoSize().width}
          />
        )}
      </Match>
      <Match when={a.imageUrl && !a.imageIsThumb}>
        <AttachmentImage attachment={a} size="card" />
      </Match>
    </Switch>
  );
}
