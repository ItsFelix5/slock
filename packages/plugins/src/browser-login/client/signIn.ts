import { parseMagicLogin } from "../protocol/link";

export function createSignIn(deps: {
  busy: (on: boolean) => void;
  connect: (link: string) => Promise<unknown>;
  // Called with undefined to take down the last failure.
  failed: (reason: unknown) => void;
}) {
  // A link works once, and can arrive twice: from the system and pasted.
  let used: string | undefined;

  return async (link: string) => {
    const next = link.trim();
    if (next === used || !parseMagicLogin(next)) return;
    used = next;
    deps.failed(undefined);
    deps.busy(true);
    await deps.connect(next).catch((reason) => {
      // Slack may never have seen it, so the same link can be tried again.
      used = undefined;
      deps.failed(reason);
    });
    deps.busy(false);
  };
}
