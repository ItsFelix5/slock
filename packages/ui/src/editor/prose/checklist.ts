import { Plugin } from "prosemirror-state";
import { toggledCheck } from "../formats";
import type { ProseEditor } from "./ProseEditor";
import { posToIndex } from "./positions";

const MARKER_WIDTH = 24;

function markerHit(line: HTMLElement, event: MouseEvent) {
  const edge =
    line.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(line).paddingLeft);
  return event.clientX >= edge - MARKER_WIDTH && event.clientX < edge;
}

export function checklistPlugin(editor: ProseEditor): Plugin {
  return new Plugin({
    props: {
      handleDOMEvents: {
        mousedown(view, event) {
          const line = event.target instanceof Element ? event.target.closest(".line") : null;
          if (!(line instanceof HTMLElement && view.editable && markerHit(line, event)))
            return false;
          const next = toggledCheck(line.dataset.list);
          if (!next) return false;
          event.preventDefault();
          const index = posToIndex(view.state.doc, view.posAtDOM(line, 0));
          editor.formatLine(index, 1, "list", next, "user");
          return true;
        },
      },
    },
  });
}
