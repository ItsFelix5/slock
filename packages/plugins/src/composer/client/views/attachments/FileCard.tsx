import { Icon, type IconName } from "@slock/ui";
import { Show } from "solid-js";
import ComposerCard from "./ComposerCard";
import FileName from "./FileName";
import ImageCard from "./ImageCard";

export default function FileCard(props: {
  disabled: boolean;
  fullSrc?: string;
  href?: string;
  icon: IconName;
  inline?: { insert: () => void; key: string };
  meta: string;
  name: string;
  onRemove: () => void;
  onRename?: (name: string) => void;
  progress?: number;
  thumbSrc?: string;
}) {
  return (
    <Show
      fallback={
        <ComposerCard
          class="composer-card-file"
          disabled={props.disabled}
          onRemove={props.onRemove}
          progress={props.progress}
        >
          <span class="composer-card-thumb flex-center">
            <Icon name={props.icon} size={24} />
          </span>
          <span class="composer-card-details flex-col">
            <FileName
              disabled={props.disabled}
              href={props.href}
              name={props.name}
              onRename={props.onRename}
            />
            <span class="text-dim">{props.meta}</span>
          </span>
        </ComposerCard>
      }
      when={props.thumbSrc}
    >
      {(src) => (
        <ImageCard
          disabled={props.disabled}
          fullSrc={props.fullSrc}
          href={props.href}
          inline={props.inline}
          name={props.name}
          onRemove={props.onRemove}
          onRename={props.onRename}
          progress={props.progress}
          src={src()}
        />
      )}
    </Show>
  );
}
