const SLACK_HOST_RE = /\.(?:slack-files|slack|slack-edge)\.com$/;
const HTTP_RE = /^https?:\/\//i;
const GIF_PATH_RE = /^[^?#]*\.gif(?:[?#]|$)/i;

export function isGifUrl(url: string | undefined): boolean {
  return !!url && GIF_PATH_RE.test(url);
}

const SLACK_FILE_CACHE_LIMIT = 1000;
const slackFileByUrl = new Map<string, boolean>();

function isSlackFile(url: string): boolean {
  const known = slackFileByUrl.get(url);
  if (known !== undefined) return known;
  const parsed = URL.parse(url);
  const result = !!parsed && parsed.protocol === "https:" && SLACK_HOST_RE.test(parsed.hostname);
  if (slackFileByUrl.size >= SLACK_FILE_CACHE_LIMIT) slackFileByUrl.clear();
  slackFileByUrl.set(url, result);
  return result;
}

export function isThirdParty(url: string | undefined): boolean {
  return !!url && HTTP_RE.test(url) && !isSlackFile(url);
}

export function fileSrc(url: string): string;
export function fileSrc(url: string | undefined): string | undefined;
export function fileSrc(url: string | undefined): string | undefined {
  return url && isSlackFile(url) ? `/api/assets?url=${encodeURIComponent(url)}` : url;
}

export function imageSrc(url: string): string;
export function imageSrc(url: string | undefined): string | undefined;
export function imageSrc(url: string | undefined): string | undefined {
  if (!url) return url;
  if (isSlackFile(url)) return fileSrc(url);
  return HTTP_RE.test(url)
    ? `https://slack-imgs.com/?c=1&o1=ro&url=${encodeURIComponent(url)}`
    : url;
}

const FULL_AVATAR_RE = /^(https:\/\/ca\.slack-edge\.com\/[^?#]*-)192(?=$|[?#])/;

export function avatarSrc(url: string | undefined, full: boolean): string | undefined {
  return imageSrc(full ? url : url?.replace(FULL_AVATAR_RE, "$172"));
}
