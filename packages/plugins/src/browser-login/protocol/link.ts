export type MagicLogin = { team: string; token: string };

const MAGIC = /^slack:\/\/([TE][A-Z0-9]+)\/magic-login\/([^/?#\s]+)\/?$/;

// What Slack's sign-in page hands to the desktop app once you have signed in there.
export function parseMagicLogin(link: string): MagicLogin | undefined {
  const [, team, token] = MAGIC.exec(link.trim()) ?? [];
  return team && token ? { team, token } : undefined;
}
