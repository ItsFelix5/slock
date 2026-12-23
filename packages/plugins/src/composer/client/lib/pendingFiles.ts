import type { SlackFile } from "@slock/types";
import { createSignal } from "solid-js";
import { savedUpload, startUpload } from "./attachUpload";
import { releasePreview } from "./inlineImages";

export function createPendingFilesStore() {
  const byDraft = new Map<string, File[]>();
  return {
    delete: (key: string) => byDraft.delete(key),
    get: (key: string) => byDraft.get(key) ?? [],
    set: (key: string, files: File[]) => byDraft.set(key, files),
  };
}

export function createPendingFileState(opts: {
  disabled: () => boolean;
  draftKey: () => string | undefined;
  store: ReturnType<typeof createPendingFilesStore>;
}) {
  const [files, setFiles] = createSignal<File[]>(() => {
    const key = opts.draftKey();
    return key ? opts.store.get(key) : [];
  });

  const store = (next: File[]) => {
    for (const file of next) startUpload(file);
    for (const file of files()) if (!next.includes(file)) releasePreview(file);
    setFiles(next);
    const key = opts.draftKey();
    if (!key) return;
    if (next.length > 0) opts.store.set(key, next);
    else opts.store.delete(key);
  };

  return {
    add(fileList: FileList | File[]) {
      if (opts.disabled()) return;
      store([...files(), ...Array.from(fileList)]);
    },
    clear(submittedKey: string) {
      opts.store.delete(submittedKey);
      if (opts.draftKey() !== submittedKey) return;
      for (const file of files()) releasePreview(file);
      setFiles([]);
    },
    files,
    saved: (): SlackFile[] => files().flatMap((file) => savedUpload(file) ?? []),
    remove(target: File) {
      if (opts.disabled()) return;
      store(files().filter((file) => file !== target));
    },
    rename(target: File, name: string) {
      if (opts.disabled()) return;
      const trimmed = name.trim();
      if (!trimmed) return;
      store(
        files().map((file) =>
          file === target && trimmed !== file.name
            ? new File([file], trimmed, { lastModified: file.lastModified, type: file.type })
            : file,
        ),
      );
    },
  };
}
