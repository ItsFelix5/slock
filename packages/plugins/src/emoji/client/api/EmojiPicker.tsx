import { service } from "@slock/core/solid";
import {
  Button,
  createResetSignal,
  inside,
  useEscapeClose,
  useListShortcuts,
  useNavigationShortcuts,
  useShortcut,
} from "@slock/ui";
import { createMemo, createSignal, For, flush, onSettled, Show, untrack } from "solid-js";
import EmojiFace from "../EmojiFace";
import EmojiPickerButton from "../EmojiPickerButton";
import { PICKER_SHORTCUTS } from "../pickerShortcuts";
import {
  gridHeight,
  moveInGrid,
  ROW_HEIGHT,
  scrollTopToReveal,
  visibleRows,
} from "./emojiGridLayout";
import type { EmojiEntry } from "./emojiSearch";
import "./EmojiPicker.css";

const emojiIndex = service("emoji");

export default function EmojiPicker(props: {
  onSelect: (name: string) => void;
  onClose: () => void;
  existingReactions?: { name: string; mine: boolean }[];
}) {
  const [query, setQuery] = createSignal("");
  const [activeIndex, setActiveIndex] = createResetSignal(query, 0);
  const [inGrid, setInGrid] = createResetSignal(query, false);
  const [scrollTop, setScrollTop] = createSignal(0);
  const [viewport, setViewport] = createSignal(0);
  const reactedAtOpen = untrack(() => props.existingReactions ?? []);

  let bodyRef: HTMLDivElement | undefined;
  let searchRef: HTMLInputElement | undefined;

  useEscapeClose(() => props.onClose());

  onSettled(() => {
    void emojiIndex.source.load();
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => searchRef?.focus());
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  });

  onSettled(() => {
    if (!bodyRef) return;
    const body = bodyRef;
    const measure = () => setViewport(body.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    return () => observer.disconnect();
  });

  const reactions = createMemo(
    () => new Map((props.existingReactions ?? []).map(({ mine, name }) => [name, mine])),
  );

  const entries = createMemo(() => {
    if (query().trim()) return emojiIndex.searchEmoji(query()).map(({ entry }) => entry);
    const reacted = reactedAtOpen
      .map(({ name }) => emojiIndex.emojiEntryByName(name))
      .filter((entry) => entry !== undefined);
    return [
      ...new Set([...reacted, ...emojiIndex.frequentEmoji(), ...emojiIndex.allEmojiEntries()]),
    ];
  });
  const rows = createMemo(() => visibleRows(entries(), scrollTop(), viewport()));
  const activeEntry = () => entries()[activeIndex()];

  const scrollTo = (top: number) => {
    setScrollTop(top);
    if (bodyRef) bodyRef.scrollTop = top;
  };

  const search = (value: string) => {
    setQuery(value);
    flush();
    scrollTo(0);
  };

  const pick = (entry: EmojiEntry | undefined, keepOpen: boolean) => {
    if (!entry) return;
    if (!(keepOpen && props.existingReactions)) props.onClose();
    props.onSelect(entry.name);
  };

  const move = (direction: "down" | "left" | "right" | "up") => {
    const next = moveInGrid(entries().length, direction, activeIndex());
    if (next === undefined) {
      if (direction === "up") setInGrid(false);
      return;
    }
    setInGrid(true);
    setActiveIndex(next);
    scrollTo(scrollTopToReveal(next, scrollTop(), viewport()));
  };

  const root = () => searchRef;
  useListShortcuts({
    edges: false,
    move: (direction) => move(direction === "up" ? "up" : "down"),
    root,
    submit: () => pick(activeEntry(), false),
  });
  useNavigationShortcuts({
    directions: ["left", "right"],
    enabled: () => inGrid() || query() === "",
    move,
    root,
  });
  useShortcut({
    ...PICKER_SHORTCUTS.keepOpen,
    handler: () => pick(activeEntry(), true),
    target: inside(root),
  });

  return (
    <div
      class="emoji-picker surface-popover flex-col"
      onMouseDown={(event) => {
        if (event.target !== searchRef) event.preventDefault();
      }}
    >
      <div class="emoji-picker-search">
        <input
          class="text-field"
          onClick={() => setInGrid(false)}
          onInput={(event) => search(event.currentTarget.value)}
          placeholder="Search emoji…"
          ref={searchRef}
          type="text"
          value={query()}
        />
      </div>
      <Show when={emojiIndex.source.loading()}>
        <div class="emoji-picker-notice">Loading workspace emoji…</div>
      </Show>
      <Show when={emojiIndex.source.failed()}>
        <div class="emoji-picker-notice flex-between gap-sm emoji-picker-error">
          <span>Couldn't load workspace emoji.</span>
          <Button onClick={() => void emojiIndex.source.load()} size="sm">
            Try again
          </Button>
        </div>
      </Show>
      <div
        class="emoji-picker-body"
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        ref={bodyRef}
      >
        <Show
          fallback={<div class="emoji-picker-empty">No emoji found</div>}
          when={entries().length > 0}
        >
          <div class="emoji-picker-grid" style={{ height: `${gridHeight(entries().length)}px` }}>
            <For each={rows()}>
              {(row) => (
                <div
                  class="emoji-picker-row flex-align-center"
                  style={{ height: `${ROW_HEIGHT}px`, top: `${row.top}px` }}
                >
                  <For each={row.entries}>
                    {(entry, column) => (
                      <EmojiPickerButton
                        active={activeIndex() === row.startIndex + column()}
                        entry={entry}
                        mine={reactions().get(entry.name)}
                        onHover={() => setActiveIndex(row.startIndex + column())}
                        onPick={(keepOpen) => pick(entry, keepOpen)}
                      />
                    )}
                  </For>
                </div>
              )}
            </For>
          </div>
        </Show>
      </div>
      <div class="emoji-picker-preview flex-align-center">
        <Show when={activeEntry()}>
          {(entry) => (
            <>
              <span class="emoji-picker-preview-face flex-center">
                <EmojiFace entry={entry()} />
              </span>
              <span class="emoji-picker-preview-names truncate-lines">
                {`:${entry().name}:`}
                <span class="text-dim">
                  {entry()
                    .aliases.map((alias) => ` :${alias}:`)
                    .join("")}
                </span>
              </span>
            </>
          )}
        </Show>
      </div>
    </div>
  );
}
