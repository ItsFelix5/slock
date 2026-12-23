import { safeMediaUrl } from "@slock/blockkit";
import { HideBrokenImage } from "@slock/ui";
import { Show } from "solid-js";
import "./AttachmentIcon.css";

export default function AttachmentIcon(props: { src: string | undefined }) {
  return (
    <Show when={safeMediaUrl(props.src)}>
      {(src) => <HideBrokenImage alt="" class="attachment-icon" loading="lazy" src={src()} />}
    </Show>
  );
}
