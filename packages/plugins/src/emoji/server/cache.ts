import { service } from "@slock/core/services";
import type { GatewayEvent } from "@slock/plugins/realtime/server/api";
import type { Credentials } from "@slock/plugins/slack/server/api/auth";
import { callSlack } from "@slock/plugins/slack/server/api/slackClient";

declare module "@slock/core/types" {
  interface Services {
    "emoji.server": ReturnType<typeof createEmojiCache>;
  }
}

type EmojiData = {
  raw: Record<string, string>;
  urls: Record<string, string>;
  aliases: Record<string, string>;
};

type CacheEntry = { data?: EmojiData; loadedAt: number; promise: Promise<EmojiData> };

export const EMOJI_TTL_MS = 60 * 60_000;

const env = service("env");

function resolveChain(
  raw: Record<string, string>,
  name: string,
): { url: string | null; endName: string } {
  let endName = name;
  let value = raw[endName];
  const seen = new Set<string>();
  while (typeof value === "string" && value.startsWith("alias:")) {
    endName = value.slice("alias:".length);
    if (seen.has(endName)) return { endName, url: null };
    seen.add(endName);
    value = raw[endName];
  }
  const url = typeof value === "string" && value.startsWith("http") ? value : null;
  return { endName, url };
}

function normalize(raw: Record<string, string>): EmojiData {
  const urls: Record<string, string> = {};
  const aliases: Record<string, string> = {};
  for (const name of Object.keys(raw)) {
    const { url, endName } = resolveChain(raw, name);
    if (url) urls[name] = url;
    if (endName !== name) aliases[name] = endName;
  }
  return { aliases, raw, urls };
}

function applyChange(raw: Record<string, string>, event: GatewayEvent) {
  const next = { ...raw };
  const changed = new Set<string>();
  const drop = (name: unknown) => {
    if (typeof name !== "string") return;
    delete next[name];
    changed.add(name);
  };
  const put = (name: unknown) => {
    if (typeof name !== "string" || typeof event.value !== "string") return;
    next[name] = event.value;
    changed.add(name);
  };
  if (event.subtype === "add") put(event.name);
  if (event.subtype === "remove" && Array.isArray(event.names)) event.names.forEach(drop);
  if (event.subtype === "rename") {
    drop(event.old_name);
    put(event.new_name);
  }
  for (const target of changed) {
    for (const [name, value] of Object.entries(next)) {
      if (value === `alias:${target}`) changed.add(name);
    }
  }
  return { changed: [...changed], next };
}

export const emojiVersion = (url: string) => Bun.hash(url).toString(36);

const emptyData = normalize({});

export function createEmojiCache() {
  const entries = new Map<string, CacheEntry>();
  const serialized = new WeakMap<EmojiData, { body: string; etag: string }>();
  const keyFor = (creds: Credentials) => `${creds.domain}|${creds.route}`;

  function dropExpired() {
    const now = env.now();
    for (const [key, entry] of entries) {
      if (now - entry.loadedAt >= EMOJI_TTL_MS) entries.delete(key);
    }
  }

  function load(creds: Credentials | null): Promise<EmojiData> {
    if (!creds) return Promise.resolve(emptyData);
    dropExpired();
    const key = keyFor(creds);
    const cached = entries.get(key);
    if (cached) return cached.data ? Promise.resolve(cached.data) : cached.promise;
    const entry: CacheEntry = {
      loadedAt: env.now(),
      promise: callSlack<{ emoji?: Record<string, string> }>("emoji.list", {}, creds)
        .then((reply) => {
          if (!reply.ok) throw new Error(`emoji.list failed: ${reply.error}`);
          entry.data = normalize(reply.emoji ?? {});
          return entry.data;
        })
        .catch((error) => {
          entries.delete(key);
          throw error;
        }),
    };
    entries.set(key, entry);
    return entry.promise;
  }

  return {
    apply(creds: Credentials, event: GatewayEvent): GatewayEvent | null {
      dropExpired();
      const entry = entries.get(keyFor(creds));
      const patch = (data: EmojiData) => normalize(applyChange(data.raw, event).next);
      const { changed, next } = applyChange(entry?.data?.raw ?? {}, event);
      if (entry?.data) entry.data = normalize(next);
      else if (entry) entry.promise = entry.promise.then((data) => (entry.data = patch(data)));
      if (changed.length === 0) return null;
      const versions: Record<string, string> = {};
      const aliases: Record<string, string> = {};
      for (const name of changed) {
        if (!(name in next)) continue;
        const { url, endName } = resolveChain(next, name);
        if (url) versions[name] = emojiVersion(url);
        if (endName !== name) aliases[name] = endName;
      }
      return { aliases, changed, type: "emoji_changed", versions };
    },
    async imageUrl(name: string | null, creds: Credentials | null): Promise<string | null> {
      if (!name) return null;
      return (await load(creds)).urls[name] ?? null;
    },
    async listJson(creds: Credentials | null) {
      const data = await load(creds);
      let json = serialized.get(data);
      if (!json) {
        const versions = Object.fromEntries(
          Object.entries(data.urls).map(([name, url]) => [name, emojiVersion(url)]),
        );
        const body = JSON.stringify({
          aliases: data.aliases,
          versions,
        });
        json = { body, etag: `W/"${Bun.hash(body).toString(36)}"` };
        serialized.set(data, json);
      }
      return json;
    },
  };
}
