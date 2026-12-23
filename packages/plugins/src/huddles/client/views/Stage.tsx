import { sameItems } from "@slock/core";
import { service } from "@slock/core/solid";
import { createEffect, createMemo, createSignal, For, onSettled } from "solid-js";
import Tile from "./Tile";
import "./Stage.css";
import { stageRects } from "./stageLayout";

const huddles = service("huddles");

const RAISED_HAND = /^(raised_)?hand(::|$)/;

export default function Stage() {
  const { call } = huddles;
  const [size, setSize] = createSignal({ height: 0, width: 0 });
  const [chosen, setChosen] = createSignal<string | null>();
  let root: HTMLDivElement | undefined;

  onSettled(() => {
    if (!root) return;
    const stage = root;
    const observer = new ResizeObserver(() =>
      setSize({ height: stage.clientHeight, width: stage.clientWidth }),
    );
    observer.observe(stage);
    return () => observer.disconnect();
  });

  const videos = createMemo(
    () =>
      new Map(
        call
          .videos()
          .map((video) => [`${video.screen ? "screen" : "person"}:${video.attendeeId}`, video]),
      ),
  );
  const people = createMemo(
    () => new Map(call.people().map((person) => [`person:${person.attendeeId}`, person])),
  );
  const screens = createMemo(() => [...videos().keys()].filter((key) => key.startsWith("screen:")));
  const keys = createMemo(
    () => {
      const hands = new Set(
        [...people()]
          .filter(([, { attendeeId }]) => RAISED_HAND.test(call.stickerOf(attendeeId) ?? ""))
          .map(([key]) => key),
      );
      const rest = [...people().keys()].filter((key) => !hands.has(key));
      return [...screens(), ...hands, ...rest];
    },
    { equals: sameItems },
  );
  const focused = createMemo(() => {
    const picked = chosen();
    if (picked === null) return;
    return picked && keys().includes(picked) ? picked : screens()[0];
  });
  const rects = createMemo(() => stageRects(keys(), focused(), size().width, size().height));

  createEffect(
    () => screens().length,
    () => void setChosen(undefined),
    { defer: true },
  );

  return (
    <div class="huddle-stage" ref={root}>
      <For each={keys()}>
        {(key) => (
          <Tile
            focused={focused() === key}
            onFocus={() => setChosen(focused() === key ? null : key)}
            person={people().get(key)}
            rect={rects().get(key)}
            video={videos().get(key)}
          />
        )}
      </For>
    </div>
  );
}
