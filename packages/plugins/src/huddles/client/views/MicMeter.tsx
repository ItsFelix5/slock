import { For } from "solid-js";

const STRIPES = Array.from({ length: 20 }, (_, index) => index);
const IDLE_LENGTH = 0.25;
const WARN_FROM = 0.6;
const HOT_FROM = 0.85;

const zone = (position: number) =>
  position >= HOT_FROM ? "hot" : position >= WARN_FROM ? "warn" : "ok";

export default function MicMeter(props: { level: number; muted: boolean }) {
  return (
    <div class={["huddle-meter", { muted: props.muted }]}>
      <For each={STRIPES}>
        {(index) => {
          const position = index / STRIPES.length;
          const lit = () => props.level > position;
          return (
            <div
              class={["huddle-stripe", zone(position), { lit: lit() }]}
              style={{
                "--stripe-length": lit()
                  ? IDLE_LENGTH + (1 - IDLE_LENGTH) * (position + 1 / STRIPES.length)
                  : IDLE_LENGTH,
              }}
            />
          );
        }}
      </For>
    </div>
  );
}
