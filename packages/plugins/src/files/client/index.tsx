import type { Setup } from "@slock/core";
import { lazyChunk } from "@slock/core/solid";
import type { SlackFile } from "@slock/types";
import { createSignal, Show } from "solid-js";
import { openFileLinksOnClick } from "./fileLinks";

const FileDetailModal = lazyChunk(() => import("./views/file-detail/FileDetailModal"));

const setup: Setup = (ctx) => {
  const [file, setFile] = createSignal<SlackFile>();
  const open = (opened: SlackFile) => setFile(opened);
  ctx.provide("files", { open });
  ctx.onCleanup(openFileLinksOnClick(open));
  ctx.add("shell.overlay", () => (
    <Show when={file()}>
      {(current) => <FileDetailModal file={current()} onClose={() => setFile(undefined)} />}
    </Show>
  ));
};

export default setup;
