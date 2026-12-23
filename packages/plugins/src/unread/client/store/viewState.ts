import type { Env } from "@slock/core";
import type { ChannelId, Ts } from "@slock/types";
import { type Accessor, createEffect, createSignal, createStore, onCleanup } from "solid-js";

type ViewKey = ChannelId | Ts;

const isWindowActive = () => document.hasFocus() && document.visibilityState === "visible";

const SEEN_SETTLE_MS = 750;

export function createViewState(env: Pick<Env, "clearTimeout" | "setTimeout">) {
  const [bottomSeen, setBottomSeenStore] = createStore<Record<string, boolean>>({});
  const [seenTs, setSeenTsStore] = createStore<Record<string, Ts | undefined>>({});
  const [windowActive, setWindowActive] = createSignal(isWindowActive());
  const syncWindowActive = () => setWindowActive(isWindowActive());
  window.addEventListener("focus", syncWindowActive);
  window.addEventListener("blur", syncWindowActive);
  document.addEventListener("visibilitychange", syncWindowActive);
  onCleanup(() => {
    window.removeEventListener("focus", syncWindowActive);
    window.removeEventListener("blur", syncWindowActive);
    document.removeEventListener("visibilitychange", syncWindowActive);
  });

  const setBottomSeen = (id: ViewKey, seen: boolean) =>
    setBottomSeenStore((state) => {
      state[id] = seen;
    });

  const setSeenTs = (id: ChannelId, ts: Ts | undefined) =>
    setSeenTsStore((state) => {
      state[id] = ts;
    });

  return {
    isViewed: (id: ViewKey) => windowActive() && !!bottomSeen[id],
    seenTsFor: (id: ChannelId) => (windowActive() ? seenTs[id] : undefined),
    setBottomSeen,
    trackSeenTs(id: Accessor<ChannelId | undefined>, ts: Accessor<Ts | undefined>) {
      createEffect(
        () => ({ id: id(), ts: ts() }),
        (view) => {
          if (!view.id) return;
          const { id } = view;
          const timer = env.setTimeout(() => setSeenTs(id, view.ts), SEEN_SETTLE_MS);
          return () => {
            env.clearTimeout(timer);
            setSeenTs(id, undefined);
          };
        },
      );
    },
    trackBottomSeen(id: Accessor<ViewKey | undefined>, seen: Accessor<boolean>) {
      createEffect(
        () => ({ id: id(), seen: seen() }),
        (view) => {
          if (!view.id) return;
          const { id } = view;
          setBottomSeen(id, view.seen);
          return () => setBottomSeen(id, false);
        },
      );
    },
  };
}
