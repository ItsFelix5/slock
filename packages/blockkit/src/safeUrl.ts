import { fileSrc } from "@slock/ui";

export { safeUrl } from "@slock/ui";

export const HTTP_URL_RE = /^https?:\/\//i;

const ASSET_PROXY_RE = /^\/api\/assets\?/;

export function safeMediaUrl(url: string | undefined): string | undefined {
  const trimmed = url?.trim();
  return trimmed && (HTTP_URL_RE.test(trimmed) || ASSET_PROXY_RE.test(trimmed))
    ? fileSrc(trimmed)
    : undefined;
}

export function safeEmbedUrl(
  url: string | undefined,
  appOrigin = window.location.origin,
): string | undefined {
  const trimmed = url?.trim();
  if (!(trimmed && HTTP_URL_RE.test(trimmed) && URL.canParse(trimmed))) return;
  return new URL(trimmed).origin === appOrigin ? undefined : trimmed;
}
