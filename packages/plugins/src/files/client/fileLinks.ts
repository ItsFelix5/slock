import { service } from "@slock/core/solid";
import { isFileId } from "@slock/slack";
import type { FileId, SlackFile } from "@slock/types";
import { onLinkClick } from "@slock/ui/linkClick";
import { loadFileDetail } from "./api/fileDetailQuery";

const SLACK_HOST = /(^|\.)slack\.com$/i;
const FILE_PATH = /^\/files\/[A-Z0-9]+\/([A-Z0-9]+)(?:\/.*)?$/i;

export function parseFileLink(href: string): FileId | undefined {
  const url = URL.parse(href);
  if (url?.protocol !== "https:" || !SLACK_HOST.test(url.hostname)) return;
  const id = FILE_PATH.exec(url.pathname)?.[1];
  return id && isFileId(id) ? id : undefined;
}

export function openFileLinksOnClick(open: (file: SlackFile) => void): () => void {
  const feedback = service("feedback");
  return onLinkClick((anchor) => {
    const fileId = parseFileLink(anchor.href);
    if (!fileId) return false;
    loadFileDetail(fileId).then(
      ({ file }) => open(file),
      () => feedback.flash("navigation", "Couldn't open that file.", "error"),
    );
    return true;
  });
}
