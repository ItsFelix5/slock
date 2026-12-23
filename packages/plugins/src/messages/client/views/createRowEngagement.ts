import type { JSX } from "@solidjs/web";
import { createSignal } from "solid-js";

type RowHover = { enter: () => void; leave: () => void };

const hoverRows = new WeakMap<Element, RowHover>();
const delegatedDocuments = new WeakSet<Document>();

function hoverRowOf(target: EventTarget | null) {
  const row = target instanceof Element ? target.closest(".message-row") : null;
  return row ? { row, hover: hoverRows.get(row) } : undefined;
}

function delegateRowHover() {
  if (delegatedDocuments.has(document)) return;
  delegatedDocuments.add(document);
  document.addEventListener("mouseover", (e) => {
    const to = hoverRowOf(e.target);
    if (to && to.row !== hoverRowOf(e.relatedTarget)?.row) to.hover?.enter();
  });
  document.addEventListener("mouseout", (e) => {
    const from = hoverRowOf(e.target);
    if (from && from.row !== hoverRowOf(e.relatedTarget)?.row) from.hover?.leave();
  });
}

export function createRowEngagement() {
  const [engaged, setEngaged] = createSignal(false);
  const [keyboardFocus, setKeyboardFocus] = createSignal<"row" | "within">();

  const events: JSX.HTMLAttributes<HTMLDivElement> = {
    onFocusIn: (e) => {
      setEngaged(true);
      setKeyboardFocus(
        e.target.matches(":focus-visible")
          ? e.target === e.currentTarget
            ? "row"
            : "within"
          : undefined,
      );
    },
    onFocusOut: (e) => {
      setKeyboardFocus(undefined);
      const next = e.relatedTarget;
      if (!(next instanceof Node && e.currentTarget.contains(next))) setEngaged(false);
    },
  };

  const rowRef = (row: HTMLDivElement) => {
    delegateRowHover();
    hoverRows.set(row, {
      enter: () => setEngaged(true),
      leave: () => {
        if (!row.querySelector(":focus-visible")) setEngaged(false);
      },
    });
  };

  return { engaged, events, keyboardFocus, rowRef };
}
