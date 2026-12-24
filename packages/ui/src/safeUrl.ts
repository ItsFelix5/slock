const SAFE_SCHEME_RE = /^(?:https?|mailto|tel|sms|slack):/i;
const BARE_DOMAIN_RE = /^(?:[a-z\d-]+\.)+[a-z][a-z\d-]+(?::\d+)?(?:[/?#]\S*)?$/i;

export function safeUrl(url: string | undefined): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return;
  if (SAFE_SCHEME_RE.test(trimmed)) return trimmed;
  return BARE_DOMAIN_RE.test(trimmed) ? `https://${trimmed}` : undefined;
}
