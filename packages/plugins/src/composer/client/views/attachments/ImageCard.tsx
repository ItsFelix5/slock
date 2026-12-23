import { HideBrokenImage, ImageLightbox, ImageUnavailable } from "@slock/ui";
import { createSignal, Show } from "solid-js";
import ComposerCard from "./ComposerCard";
import FileName from "./FileName";

export default function ImageCard(props: {
  disabled: boolean;
  fullSrc?: string;
  href?: string;
  inline?: { insert: () => void; key: string };
  name: string;
  onRemove: () => void;
  onRename?: (name: string) => void;
  progress?: number;
  src: string;
}) {
  const [open, setOpen] = createSignal(false);
  return (
    <ComposerCard
      class="composer-card-image"
      disabled={props.disabled}
      inline={props.inline}
      onRemove={props.onRemove}
      progress={props.progress}
    >
      <button class="composer-card-thumb btn-reset" onClick={() => setOpen(true)} type="button">
        <HideBrokenImage
          alt={props.name}
          class="fill"
          fallback={<ImageUnavailable compact />}
          src={props.src}
        />
      </button>
      <span class="composer-card-caption flex-center">
        <FileName
          disabled={props.disabled}
          href={props.href}
          name={props.name}
          onRename={props.onRename}
        />
      </span>
      <Show when={open()}>
        <ImageLightbox
          gallery={[{ alt: props.name, src: props.fullSrc ?? props.src }]}
          index={0}
          onClose={() => setOpen(false)}
          onIndexChange={() => {}}
        />
      </Show>
    </ComposerCard>
  );
}
