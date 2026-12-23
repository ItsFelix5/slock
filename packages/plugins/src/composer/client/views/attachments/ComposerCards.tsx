import { safeMediaUrl } from "@slock/blockkit";
import { fileIconName, fileMeta } from "@slock/plugins/files/client/api/fileSummary";
import { plainTitle } from "@slock/plugins/users/client/api";
import { fileTypeOf } from "@slock/slack";
import type { SlackFile } from "@slock/types";
import { For, Show } from "solid-js";
import { uploadProgress } from "../../lib/attachUpload";
import { fileKey, isInlinable, previewUrl } from "../../lib/inlineImages";
import type { LinkPreview } from "../../lib/linkPreviews";
import type { createPendingFileState } from "../../lib/pendingFiles";
import FileCard from "./FileCard";
import LinkCard from "./LinkCard";
import { useCardShortcuts } from "./useCardShortcuts";

function PendingFileCard(props: {
  disabled: boolean;
  file: File;
  onInline: () => void;
  onRemove: () => void;
  onRename: (name: string) => void;
}) {
  const { file } = props;
  const type = { ...fileTypeOf({ mimetype: file.type, name: file.name }), size: file.size };
  return (
    <FileCard
      disabled={props.disabled}
      icon={fileIconName(type)}
      inline={isInlinable(file) ? { insert: props.onInline, key: fileKey(file) } : undefined}
      meta={fileMeta(type)}
      name={file.name}
      onRemove={props.onRemove}
      onRename={props.onRename}
      progress={uploadProgress(file)}
      thumbSrc={type.isImage ? previewUrl(file) : undefined}
    />
  );
}

export default function ComposerCards(props: {
  disabled: boolean;
  existingFiles: SlackFile[];
  focusEditor: () => void;
  inlineKeys: ReadonlySet<string>;
  onInline: (file: File) => void;
  onRemoveExisting: (id: string) => void;
  onRemovePreview: (preview: LinkPreview) => void;
  pendingFiles: ReturnType<typeof createPendingFileState>;
  previews: LinkPreview[];
  root: () => HTMLElement | undefined;
}) {
  let cards: HTMLDivElement | undefined;
  const shownFiles = () =>
    props.pendingFiles.files().filter((file) => !props.inlineKeys.has(fileKey(file)));
  const hasCards = () =>
    props.existingFiles.length > 0 || shownFiles().length > 0 || props.previews.length > 0;
  useCardShortcuts({ cards: () => cards, enabled: hasCards, root: () => props.root() });
  const removing = (remove: () => void) => () => {
    remove();
    props.focusEditor();
  };
  return (
    <Show when={hasCards()}>
      <div class="composer-cards" ref={cards}>
        <For each={props.existingFiles}>
          {(file) => (
            <FileCard
              disabled={props.disabled}
              fullSrc={safeMediaUrl(file.urlPrivate)}
              href={safeMediaUrl(file.urlPrivate)}
              icon={fileIconName(file)}
              meta={fileMeta(file)}
              name={plainTitle(file.title || file.name)}
              onRemove={removing(() => props.onRemoveExisting(file.id))}
              thumbSrc={file.isImage ? safeMediaUrl(file.thumbUrl) : undefined}
            />
          )}
        </For>
        <For each={shownFiles()}>
          {(file) => (
            <PendingFileCard
              disabled={props.disabled}
              file={file}
              onInline={() => props.onInline(file)}
              onRemove={removing(() => props.pendingFiles.remove(file))}
              onRename={(name) => props.pendingFiles.rename(file, name)}
            />
          )}
        </For>
        <For each={props.previews}>
          {(preview) => (
            <LinkCard
              disabled={props.disabled}
              onRemove={removing(() => props.onRemovePreview(preview))}
              preview={preview}
            />
          )}
        </For>
      </div>
    </Show>
  );
}
