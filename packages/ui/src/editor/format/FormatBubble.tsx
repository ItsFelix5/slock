import { service } from "@slock/core/solid";
import { createEffect, createSignal, For, Show, untrack } from "solid-js";
import IconButton from "../../button/IconButton";
import { useShortcut } from "../../hooks/useShortcut";
import FloatingPanel from "../../overlay/floating/FloatingPanel";
import Tooltip from "../../overlay/Tooltip";
import type { EditorRange, EditorTarget } from "../editorTarget";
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
  target: EditorTarget | undefined;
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
  const [linkRange, setLinkRange] = createSignal<EditorRange>();
  const [tagRange, setTagRange] = createSignal<EditorRange>();

  const startLink = () => {
    const range = props.target?.getSelection();
    if (!range || range.length === 0) return;
    if (active().link) props.target?.formatText(range, { link: false }, "user");
    else setLinkRange(range);
  };

  const endLink = (restoreSelection: boolean) => {
    const range = linkRange();
    setLinkRange(undefined);
    if (range && restoreSelection) props.target?.setSelection(range, "user");
  };

  const submitLink = (url: string) => {
    const range = linkRange();
    if (range && url) {
      const href = URL_SCHEME_RE.test(url) ? url : `https://${url}`;
      props.target?.formatText(range, { link: href }, "user");
    }
    endLink(true);
  };

  const endTag = (restoreSelection: boolean) => {
    const range = tagRange();
    setTagRange(undefined);
    if (range && restoreSelection) props.target?.setSelection(range, "user");
  };

  const startTag = () => {
    const range = props.target?.getSelection();
    if (!range || range.length === 0) return;
    if (active().tag || active().client_highlight) {
      props.target?.formatText(range, { client_highlight: false, tag: false }, "user");
    } else setTagRange(range);
  };

  const pickColor = (choice: ColorChoice) => {
    const range = tagRange();
    if (range) {
      const highlight = choice === "highlight";
      props.target?.formatText(
        range,
        { client_highlight: highlight, tag: highlight ? false : choice },
        "user",
      );
    }
    endTag(true);
  };

  const press = (button: BubbleButton) => {
    const { target } = props;
    if (!target) return;
    if (button.kind === "link") startLink();
    else if (button.kind === "tag") startTag();
    else if (button.kind === "inline") target.toggleInline(button.format);
    else toggleBlockFormat(target, button);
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
    () => props.target,
    (target) => {
      if (!target) return;
      const element = document.createElement("div");
      element.className = "format-bubble-anchor";
      target.container.append(element);

      const refresh = () => {
        if (untrack(linkRange) || untrack(tagRange)) return;
        const typing = target.isEnabled() && document.activeElement === target.root;
        const range = typing ? target.getSelection() : null;
        const bounds = range && range.length > 0 ? target.getBounds(range) : null;
        const format = range ? target.getFormat(range) : {};
        const span = bounds && visibleSpan(bounds, format, target.container.clientHeight);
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

      const unsubscribe = target.subscribe(refresh);
      target.root.addEventListener("scroll", refresh);
      target.root.addEventListener("mousedown", hide);
      return () => {
        unsubscribe();
        target.root.removeEventListener("scroll", refresh);
        target.root.removeEventListener("mousedown", hide);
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
