import { defined } from "@slock/core";
import { completeUploads, uploadBytes } from "@slock/plugins/slack/client/api";
import type { SlackFile } from "@slock/types";
import { type Accessor, createSignal } from "solid-js";

type Upload = {
  listeners: Set<(fraction: number) => void>;
  progress: Accessor<number | undefined>;
  saved: Accessor<SlackFile | undefined>;
  uploaded: Promise<SlackFile>;
};

const uploads = new WeakMap<File, Upload>();

export function startUpload(file: File): Upload {
  const current = uploads.get(file);
  if (current && current.progress() !== undefined) return current;
  const [progress, setProgress] = createSignal<number | undefined>(0);
  const [saved, setSaved] = createSignal<SlackFile | undefined>(undefined);
  const listeners = new Set<(fraction: number) => void>();
  const uploaded = uploadBytes({ file }, (fraction) => {
    setProgress(fraction);
    for (const listener of listeners) listener(fraction);
  })
    .then(async (bytes) => defined((await completeUploads([bytes]))[0]))
    .then((done) => {
      setProgress(1);
      setSaved(done);
      return done;
    });
  uploaded.catch(() => setProgress(undefined));
  const upload = { listeners, progress, saved, uploaded };
  uploads.set(file, upload);
  return upload;
}

export function uploadProgress(file: File) {
  return uploads.get(file)?.progress();
}

export function savedUpload(file: File) {
  return uploads.get(file)?.saved();
}

export function uploadForSend(file: File, onProgress: (fraction: number) => void) {
  const upload = startUpload(file);
  upload.listeners.add(onProgress);
  return upload.uploaded.finally(() => upload.listeners.delete(onProgress));
}

export function uploadAll(files: File[]): Promise<SlackFile[]> {
  return Promise.all(files.map((file) => startUpload(file).uploaded));
}
