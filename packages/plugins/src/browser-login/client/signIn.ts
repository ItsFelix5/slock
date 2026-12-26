import { parseMagicLogin } from "../protocol/link";

export function createSignIn(deps: {
  connect: (link: string) => Promise<unknown>;
  failed: (reason: unknown) => void;
  offer: (link: string | undefined) => void;
}) {
  // Only a sign-in this page started finishes by itself: any web page can open a slack:// link.
  let expected = false;

  async function use(link: string) {
    expected = false;
    deps.offer(undefined);
    deps.failed(undefined);
    await deps.connect(link).catch(deps.failed);
  }

  return {
    expect() {
      expected = true;
    },
    arrived(link: string) {
      if (!parseMagicLogin(link)) return;
      if (expected) void use(link);
      else deps.offer(link);
    },
    use,
  };
}
