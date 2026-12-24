import type { EditorView } from "prosemirror-view";
import type { TargetBounds } from "../editorTarget";
import { indexToPos } from "./positions";

function spanRect(view: EditorView, index: number, length: number) {
  const { doc } = view.state;
  const start = view.domAtPos(indexToPos(doc, index));
  const end = view.domAtPos(indexToPos(doc, index + length));
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range.getBoundingClientRect();
}

export function boundsOf(
  view: EditorView,
  container: HTMLElement,
  index: number,
  length: number,
): TargetBounds {
  const origin = container.getBoundingClientRect();
  const rect = length
    ? spanRect(view, index, length)
    : view.coordsAtPos(indexToPos(view.state.doc, index));
  return {
    bottom: rect.bottom - origin.top,
    height: rect.bottom - rect.top,
    left: rect.left - origin.left,
    right: rect.right - origin.left,
    top: rect.top - origin.top,
    width: rect.right - rect.left,
  };
}
