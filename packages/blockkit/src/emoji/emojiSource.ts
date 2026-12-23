import { createContext, createSignal, useContext } from "solid-js";
import { createStillEmojiCache, decodeStillEmoji, type StillEmoji } from "./stillEmoji";

export interface EmojiList {
  aliases: ReadonlyMap<string, string>;
  urls: ReadonlyMap<string, string>;
}

export interface EmojiPatch extends EmojiList {
  changed: readonly string[];
}

export interface EmojiSource {
  aliasTarget(name: string): string | undefined;
  failed(): boolean;
  load(): Promise<void>;
  loading(): boolean;
  names(): string[];
  patch(change: EmojiPatch): void;
  still(url: string): Promise<StillEmoji>;
  url(name: string): string | null | undefined;
}

const emptyList: EmojiList = { aliases: new Map(), urls: new Map() };

function patched(
  previous: ReadonlyMap<string, string>,
  changed: readonly string[],
  next: ReadonlyMap<string, string>,
) {
  const result = new Map(previous);
  for (const name of changed) result.delete(name);
  for (const [name, value] of next) result.set(name, value);
  return result;
}

export function createEmojiSource(loadList: () => Promise<EmojiList>): EmojiSource {
  const [state, setState] = createSignal<"idle" | "loading" | "loaded" | "error">("idle", {
    ownedWrite: true,
  });
  const [list, setList] = createSignal(emptyList);
  const still = createStillEmojiCache();
  let pending: Promise<void> | undefined;

  function load() {
    if (pending) return pending;
    setState("loading");
    const current: Promise<void> = loadList().then(
      (next) => {
        if (pending !== current) return;
        setList(next);
        setState("loaded");
      },
      () => {
        if (pending !== current) return;
        pending = undefined;
        setState("error");
      },
    );
    pending = current;
    return current;
  }

  return {
    aliasTarget: (name) => list().aliases.get(name),
    failed: () => state() === "error",
    load,
    loading: () => state() === "loading",
    names: () => [...new Set([...list().urls.keys(), ...list().aliases.keys()])],
    patch({ changed, aliases, urls }) {
      void pending?.then(() =>
        setList((previous) => ({
          aliases: patched(previous.aliases, changed, aliases),
          urls: patched(previous.urls, changed, urls),
        })),
      );
    },
    still,
    url(name) {
      const url = list().urls.get(name);
      if (url !== undefined) return url;
      return state() === "loaded" ? null : undefined;
    },
  };
}

const inertEmojiSource: EmojiSource = {
  aliasTarget: () => undefined,
  failed: () => false,
  load: () => Promise.resolve(),
  loading: () => false,
  names: () => [],
  patch: () => {},
  still: decodeStillEmoji,
  url: () => null,
};

export const EmojiSourceContext = createContext<EmojiSource>(inertEmojiSource);

export function useEmojiSource(): EmojiSource {
  return useContext(EmojiSourceContext);
}
