import { createEmojiSource, type EmojiList } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import type { GatewayEvent } from "@slock/types";

const env = service("env");

type EmojiChange = Extract<GatewayEvent, { type: "emoji_changed" }>;

const emojiUrls = (versions: Record<string, string>) =>
  new Map(
    Object.entries(versions).map(([name, version]) => [
      name,
      `/api/emoji/${encodeURIComponent(name)}?v=${version}`,
    ]),
  );

async function fetchEmojiList(): Promise<EmojiList> {
  const res = await env.fetch("/api/emoji");
  if (!res.ok) throw new Error(`Emoji list failed (${res.status})`);
  const data: {
    aliases: Record<string, string>;
    versions: Record<string, string>;
  } = await res.json();
  return {
    aliases: new Map(Object.entries(data.aliases)),
    urls: emojiUrls(data.versions),
  };
}

export function createCustomEmojiSource() {
  const source = createEmojiSource(fetchEmojiList);
  return {
    ...source,
    apply({ changed = [], versions = {}, aliases = {} }: EmojiChange) {
      source.patch({
        aliases: new Map(Object.entries(aliases)),
        changed,
        urls: emojiUrls(versions),
      });
    },
  };
}
