import { service } from "@slock/core/solid";
import { createEffect, createSignal, For, Show, untrack } from "solid-js";
import IconButton from "../../button/IconButton";
import { useShortcut } from "../../hooks/useShortcut";
import FloatingPanel from "../../overlay/floating/FloatingPanel";
import Tooltip from "../../overlay/Tooltip";
import { toggleInlineFormat } from "../editorShortcuts";
import type Quill from "../quill";
import type { Range } from "../quill";
import { visibleSpan } from "./bubbleVisibility";
import FormatBubbleColors, { type ColorChoice } from "./FormatBubbleColors";
import FormatBubbleLink from "./FormatBubbleLink";
import {
  BUBBLE_BUTTONS,
  type BubbleButton,
  buttonHint,
  isButtonActive,
  toggleBlockFormat,
} from "./formatBubbleButtons";

const URL_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

const ui = service("ui");

interface FormatBubbleProps {
  checklists?: boolean;
  formats: string[];
  quill: Quill | undefined;
}

export default function FormatBubble(props: FormatBubbleProps) {
  const buttons = () =>
    BUBBLE_BUTTONS.filter(
      (button) =>
        props.formats.includes(button.format) &&
        (props.checklists || !("value" in button && button.value === "unchecked")),
    );
  const [open, setOpen] = createSignal(false);
  const [active, setActive] = createSignal<Record<string, unknown>>({});
  const [anchor, setAnchor] = createSignal<HTMLDivElement | undefined>(undefined, {
    equals: false,
  });
  const [linkRange, setLinkRange] = createSignal<Range>();
  const [tagRange, setTagRange] = createSignal<Range>();

  const startLink = () => {
    const range = props.quill?.getSelection();
    if (!range || range.length === 0) return;
    if (active().link) props.quill?.formatText(range.index, range.length, "link", false, "user");
    else setLinkRange(range);
  };

  const endLink = (restoreSelection: boolean) => {
    const range = linkRange();
    setLinkRange(undefined);
    if (range && restoreSelection) props.quill?.setSelection(range.index, range.length, "user");
  };

  const submitLink = (url: string) => {
    const range = linkRange();
    if (range && url) {
      const href = URL_SCHEME_RE.test(url) ? url : `https://${url}`;
      props.quill?.formatText(range.index, range.length, "link", href, "user");
    }
    endLink(true);
  };

  const endTag = (restoreSelection: boolean) => {
    const range = tagRange();
    setTagRange(undefined);
    if (range && restoreSelection) props.quill?.setSelection(range.index, range.length, "user");
  };

  const startTag = () => {
    const range = props.quill?.getSelection();
    if (!range || range.length === 0) return;
    if (active().tag || active().client_highlight) {
      props.quill?.formatText(
        range.index,
        range.length,
        { client_highlight: false, tag: false },
        "user",
      );
    } else setTagRange(range);
  };

  const pickColor = (choice: ColorChoice) => {
    const range = tagRange();
    if (range) {
      const highlight = choice === "highlight";
      props.quill?.formatText(
        range.index,
        range.length,
        { client_highlight: highlight, tag: highlight ? false : choice },
        "user",
      );
    }
    endTag(true);
  };

  const press = (button: BubbleButton) => {
    const { quill } = props;
    if (!quill) return;
    if (button.kind === "link") startLink();
    else if (button.kind === "tag") startTag();
    else if (button.kind === "inline") toggleInlineFormat(quill, button.format);
    else toggleBlockFormat(quill, button, isButtonActive(button, active()));
  };

  useShortcut({
    allowInInputs: true,
    combo: { key: "u", mod: true, shift: true },
    enabled: () => open() && !linkRange() && !tagRange() && props.formats.includes("link"),
    group: "Formatting",
    handler: startLink,
    id: "composer.link",
    label: "Link",
    manual: true,
    scope: "composer",
  });

  useShortcut({
    allowInInputs: true,
    combo: { key: "k", mod: true, shift: true },
    enabled: () => open() && !linkRange() && !tagRange() && props.formats.includes("tag"),
    group: "Formatting",
    handler: startTag,
    id: "composer.tag",
    label: "Tag",
    manual: true,
    scope: "composer",
  });

  createEffect(
    () => props.quill,
    (quill) => {
      if (!quill) return;
      const element = document.createElement("div");
      element.className = "format-bubble-anchor";
      quill.container.append(element);

      const refresh = () => {
        if (untrack(linkRange) || untrack(tagRange)) return;
        const typing = quill.isEnabled() && document.activeElement === quill.root;
        const range = typing ? quill.getSelection() : null;
        const bounds =
          range && range.length > 0 ? quill.getBounds(range.index, range.length) : null;
        const format = range ? quill.getFormat(range) : {};
        const span = bounds && visibleSpan(bounds, format, quill.container.clientHeight);
        if (!(bounds && span)) {
          setOpen(false);
          return;
        }
        Object.assign(element.style, {
          height: `${span.height}px`,
          left: `${bounds.left}px`,
          top: `${span.top}px`,
          width: `${bounds.width}px`,
        });
        setActive(format);
        setAnchor(element);
        setOpen(true);
      };
      const hide = () => {
        setLinkRange(undefined);
        setTagRange(undefined);
        setOpen(false);
      };

      quill.on("editor-change", refresh);
      quill.root.addEventListener("scroll", refresh);
      quill.root.addEventListener("mousedown", hide);
      return () => {
        quill.off("editor-change", refresh);
        quill.root.removeEventListener("scroll", refresh);
        quill.root.removeEventListener("mousedown", hide);
        element.remove();
        hide();
      };
    },
  );

  return (
    <Show when={buttons().length > 0}>
      <FloatingPanel
        align="center"
        anchor={anchor}
        class="format-bubble surface-popover flex-align-center gap-xs"
        gap={6}
        onMouseDown={(event) => {
          if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
        }}
        open={open()}
        placement="top"
      >
        <Show
          fallback={
            <Show
              fallback={
                <FormatBubbleLink
                  onBlur={() => endLink(false)}
                  onCancel={() => endLink(true)}
                  onSubmit={submitLink}
                />
              }
              when={!linkRange()}
            >
              <For each={buttons()}>
                {(button) => (
                  <Tooltip content={buttonHint(button, ui.shortcuts.list())}>
                    <IconButton
                      active={isButtonActive(button, active())}
                      icon={button.icon}
                      onClick={() => press(button)}
                      size="sm"
                      tabindex={-1}
                    />
                  </Tooltip>
                )}
              </For>
            </Show>
          }
          when={tagRange()}
        >
          <FormatBubbleColors
            onBlur={() => endTag(false)}
            onCancel={() => endTag(true)}
            onPick={pickColor}
          />
        </Show>
      </FloatingPanel>
    </Show>
  );
}
