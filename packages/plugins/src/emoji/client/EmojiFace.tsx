import { service } from "@slock/core/solid";
import { Show } from "solid-js";
import type { EmojiEntry } from "./api/emojiSearch";

const emoji = service("emoji");

export default function EmojiFace(props: { entry: EmojiEntry }) {
  return (
    <Show fallback={props.entry.unicode ?? "❔"} when={emoji.source.url(props.entry.name)}>
      {(url) => <img alt="" decoding="async" loading="lazy" src={url()} />}
    </Show>
  );
}
