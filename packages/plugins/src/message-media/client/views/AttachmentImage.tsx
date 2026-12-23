import { safeMediaUrl } from "@slock/blockkit";
import { Slot } from "@slock/core/solid";
import type { Attachment } from "@slock/types";
import { ConstrainedImage, constrainMediaDimensions } from "@slock/ui";
import { Show } from "solid-js";
import "./AttachmentCard.css";

type Size = "card" | "frame" | "thumb";

const SIZES: Record<Size, readonly [number, number, number, number]> = {
  card: [436, 280, 240, 160],
  frame: [360, 320, 360, 180],
  thumb: [80, 80, 80, 80],
};

export default function AttachmentImage(props: { attachment: Attachment; size: Size }) {
  const a = props.attachment;
  const dimensions = () =>
    constrainMediaDimensions(a.imageWidth, a.imageHeight, ...SIZES[props.size]);
  return (
    <Show when={safeMediaUrl(a.imageUrl)}>
      {(url) => (
        <ConstrainedImage
          alt=""
          class="attachment-image"
          height={dimensions().height}
          overlay={
            props.size === "thumb" ? undefined : (
              <Slot attachment={a} point="message-media.attachmentOverlay" />
            )
          }
          src={url()}
          width={dimensions().width}
        />
      )}
    </Show>
  );
}
