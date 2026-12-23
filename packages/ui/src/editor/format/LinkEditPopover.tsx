import { createEffect, createSignal, Show } from "solid-js";
import IconButton from "../../button/IconButton";
import { useClickOutside } from "../../hooks/useClickOutside";
import { useEscapeClose } from "../../hooks/useEscapeClose";
import { useEditShortcuts } from "../../hooks/useNavShortcuts";
import FloatingPanel from "../../overlay/floating/FloatingPanel";
import "./LinkEditPopover.css";

interface LinkEditPopoverProps {
  anchor: () => HTMLElement | undefined;
  button: boolean;
  onClose: () => void;
  onToggleButton?: () => void;
  onUpdate: (url: string, text: string) => void;
  open: boolean;
  text: string;
  url: string;
}

export default function LinkEditPopover(props: LinkEditPopoverProps) {
  const [url, setUrl] = createSignal(() => (props.open ? props.url : ""));
  const [text, setText] = createSignal(() => (props.open ? props.text : ""));
  let panelRef: HTMLDivElement | undefined;
  let urlInput: HTMLInputElement | undefined;

  createEffect(
    () => props.open,
    (isOpen) => {
      if (isOpen) queueMicrotask(() => urlInput?.select());
    },
  );

  const commitAndClose = () => {
    props.onUpdate(url(), text());
    props.onClose();
  };

  useClickOutside([props.anchor, () => panelRef], () => {
    if (props.open) commitAndClose();
  });
  useEscapeClose(props.onClose, () => props.open);

  useEditShortcuts({
    commit: commitAndClose,
    enabled: () => props.open,
    root: () => panelRef,
  });

  const handleFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || panelRef?.contains(next)) return;
    if (props.open) commitAndClose();
  };

  return (
    <FloatingPanel
      anchor={props.anchor}
      class="link-edit-popover surface-popover"
      onFocusOut={handleFocusOut}
      onAnchorLost={props.onClose}
      open={props.open}
      panelRef={(element) => {
        panelRef = element;
      }}
    >
      <div class="link-edit-form flex-col gap-sm">
        <label class="link-edit-field flex-col gap-xs">
          <span>Text</span>
          <input
            class="text-field"
            onInput={(event) => setText(event.currentTarget.value)}
            type="text"
            value={text()}
          />
        </label>
        <label class="link-edit-field flex-col gap-xs">
          <span>Link</span>
          <input
            class="text-field"
            onInput={(event) => setUrl(event.currentTarget.value)}
            ref={urlInput}
            type="text"
            value={url()}
          />
        </label>
        <Show when={props.onToggleButton}>
          {(toggle) => (
            <IconButton
              active={props.button}
              class="link-edit-button"
              icon="left-click"
              label="Show as button"
              onClick={toggle()}
              size="sm"
            />
          )}
        </Show>
      </div>
    </FloatingPanel>
  );
}
