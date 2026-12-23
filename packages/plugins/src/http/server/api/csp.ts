export type CspDirectives = Record<string, string[]>;

declare module "@slock/core/types" {
  interface Points {
    "http.csp": CspDirectives | (() => CspDirectives);
  }
}

const POLICY_FREE_TYPE_RE =
  /^(?:application\/json|text\/css|font\/|image\/(?!svg)|audio\/|video\/)/i;

export function needsCsp(response: Response): boolean {
  if (response.status === 304) return false;
  return !POLICY_FREE_TYPE_RE.test(response.headers.get("content-type") ?? "");
}
