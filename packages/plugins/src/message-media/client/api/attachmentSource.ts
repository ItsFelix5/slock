import { safeUrl } from "@slock/blockkit";
import { decodeTextEntities } from "@slock/slack";
import type { Attachment } from "@slock/types";
import { isGifUrl } from "@slock/ui";

const WWW_PREFIX = /^www\./;

export const attachmentUrl = (url: string | undefined) => safeUrl(decodeTextEntities(url ?? ""));

export const attachmentHref = (a: Attachment) =>
  attachmentUrl(a.titleLink) ?? attachmentUrl(a.fromUrl);

export function attachmentSource(a: Attachment): string | undefined {
  const url = attachmentUrl(a.fromUrl);
  const host = url && URL.canParse(url) ? new URL(url).hostname.replace(WWW_PREFIX, "") : undefined;
  return a.serviceName || host || undefined;
}

export const hasPlayer = (a: Attachment) => !!(a.embedUrl || a.videoUrl);

export function bareImageTitle(a: Attachment): string | undefined {
  if (!a.imageUrl || hasPlayer(a)) return;
  const hasBody = !!(
    a.text ||
    a.blocks?.length ||
    a.fields?.length ||
    a.files?.length ||
    a.actions?.length
  );
  if (isGifUrl(a.imageUrl)) return a.fromUrl || !hasBody ? "GIF" : undefined;
  if (hasBody || a.title || a.authorName || a.footer) return;
  return attachmentSource(a) ?? "Image";
}
