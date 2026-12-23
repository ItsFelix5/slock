import { decodeTextEntities } from "@slock/slack";
import { Tooltip } from "@slock/ui";
import type { JSX } from "@solidjs/web";
import { createEffect, createMemo, createSignal, For, Match, Switch } from "solid-js";
import { useEmojiFreeze } from "../context";
import { EMOJI_TOKEN_RE, resolveEmojiGlyph } from "./emoji";
import { useEmojiSource } from "./emojiSource";
import "./EmojiText.css";
import { defined } from "@slock/core";
import EmojiPreview from "./EmojiPreview";
import { STILL_EMOJI_SIZE } from "./stillEmoji";

type Part = { type: "text"; value: string } | { type: "emoji"; name: string };

function splitParts(text: string): Part[] {
  const result: Part[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(EMOJI_TOKEN_RE)) {
    const index = match.index ?? 0;
    if (index > lastIndex) result.push({ type: "text", value: text.slice(lastIndex, index) });
    result.push({ name: defined(match[1]), type: "emoji" });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) result.push({ type: "text", value: text.slice(lastIndex) });
  return result;
}

function EmojiAnchor(props: { children: JSX.Element; name: string; noPreview?: boolean }) {
  return (
    <Tooltip
      class="emoji-anchor"
      content={<EmojiPreview name={props.name} />}
      disabled={props.noPreview}
    >
      {props.children}
    </Tooltip>
  );
}

function StillEmojiImg(props: { name: string; url: string; onError?: () => void }) {
  const emoji = useEmojiSource();
  let canvas: HTMLCanvasElement | undefined;
  createEffect(
    () => props.url,
    (url) => {
      let stale = false;
      emoji.still(url).then(
        ({ bitmap, x, y }) => {
          if (!stale) canvas?.getContext("2d")?.drawImage(bitmap, x, y);
        },
        () => {
          if (!stale) props.onError?.();
        },
      );
      return () => {
        stale = true;
      };
    },
  );
  return (
    <canvas
      aria-label={`:${props.name}:`}
      class="emoji-img"
      data-emoji-name={props.name}
      height={STILL_EMOJI_SIZE}
      ref={canvas}
      role="img"
      width={STILL_EMOJI_SIZE}
    />
  );
}

export function EmojiGlyph(props: { glyph: string; name: string; noPreview?: boolean }) {
  return (
    <EmojiAnchor name={props.name} noPreview={props.noPreview}>
      <span class="emoji" data-emoji-name={props.name}>
        {props.glyph}
      </span>
    </EmojiAnchor>
  );
}

function EmojiPart(props: { name: string; noPreview?: boolean }) {
  const freeze = useEmojiFreeze();
  const emoji = useEmojiSource();
  const [brokenUrl, setBrokenUrl] = createSignal<string | null>();
  const url = createMemo(() => {
    const candidate = emoji.url(props.name);
    return candidate === brokenUrl() ? undefined : candidate;
  });
  const unicode = createMemo(() => resolveEmojiGlyph(props.name, emoji));
  createEffect(
    () => !unicode() && url() === undefined && !emoji.failed(),
    (needsLoad) => {
      if (needsLoad) void emoji.load();
    },
  );
  const onError = () => setBrokenUrl(emoji.url(props.name));
  return (
    <Switch fallback={<span class="emoji-missing">{`:${props.name}:`}</span>}>
      <Match when={url()}>
        {(src) => (
          <EmojiAnchor name={props.name} noPreview={props.noPreview}>
            {freeze() ? (
              <StillEmojiImg name={props.name} onError={onError} url={src()} />
            ) : (
              <img
                alt={`:${props.name}:`}
                class="emoji-img"
                data-emoji-name={props.name}
                decoding="async"
                onError={onError}
                src={src()}
              />
            )}
          </EmojiAnchor>
        )}
      </Match>
      <Match when={unicode()}>
        {(glyph) => <EmojiGlyph glyph={glyph()} name={props.name} noPreview={props.noPreview} />}
      </Match>
      <Match when={url() === undefined}>
        <span class="emoji-img emoji-placeholder" data-emoji-name={props.name} />
      </Match>
    </Switch>
  );
}

function TextPart(props: { noPreview?: boolean; part: Part }) {
  return props.part.type === "text" ? (
    props.part.value
  ) : (
    <EmojiPart name={props.part.name} noPreview={props.noPreview} />
  );
}

export default function EmojiText(props: { noPreview?: boolean; text: string }) {
  return (
    <For each={splitParts(decodeTextEntities(props.text))}>
      {(part) => <TextPart noPreview={props.noPreview} part={part} />}
    </For>
  );
}
