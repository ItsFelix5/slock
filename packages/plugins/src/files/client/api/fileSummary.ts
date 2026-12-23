import { defined } from "@slock/core";
import { plainTitle } from "@slock/plugins/users/client/api";
import type { SlackFile } from "@slock/types";
import { formatSize, type IconName } from "@slock/ui";

type FileType = Pick<
  SlackFile,
  "filetype" | "isAudio" | "isImage" | "isMail" | "isPdf" | "isVideo"
>;

export function isCanvasFile(file: FileType) {
  return file.filetype === "quip";
}

export function fileKindLabel(file: FileType): string | undefined {
  return isCanvasFile(file) ? "Canvas" : file.filetype?.toUpperCase();
}

export function fileMeta(file: FileType & Pick<SlackFile, "size">): string {
  return [fileKindLabel(file), isCanvasFile(file) ? undefined : formatSize(file.size)]
    .filter(Boolean)
    .join(" · ");
}

export function formatFileDate(seconds: number | undefined): string {
  if (!seconds) return "";
  return new Date(seconds * 1000).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function fileIconName(file: FileType): IconName {
  if (isCanvasFile(file)) return "canvas";
  if (file.isPdf) return "pdf-file";
  if (file.isVideo) return "video";
  if (file.isMail) return "email";
  if (file.isAudio) return "sound";
  if (file.isImage) return "image";
  return "file";
}

export function fileSummaryIcon(files: SlackFile[]): IconName {
  const icon = fileIconName(defined(files[0]));
  return files.every((file) => fileIconName(file) === icon) ? icon : "files";
}

export function fileSummaryLabel(files: SlackFile[]): string {
  return files.length === 1
    ? plainTitle(defined(files[0]).title || defined(files[0]).name)
    : `${files.length} files`;
}
