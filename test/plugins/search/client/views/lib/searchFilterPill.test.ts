import { expect, test } from "bun:test";
import Quill from "@slock/ui/editor/quill";
import { loadQueryIntoQuill } from "../../../../../../packages/plugins/src/search/client/views/lib/searchFilterPill";

test("a caret dropped inside a pill moves out to where typing works", () => {
  const quill = new Quill(document.body.appendChild(document.createElement("div")), {
    formats: ["filter"],
  });
  loadQueryIntoQuill(quill, "is:thread");
  const pill = quill.root.querySelector(".search-filter-pill");
  const label = pill?.querySelector('[contenteditable="false"]');
  const leftGuard = pill?.firstChild;
  const rightGuard = pill?.lastChild;
  expect(pill?.hasAttribute("contenteditable")).toBe(false);
  if (!(label && leftGuard && rightGuard)) throw new Error("no pill");

  const drops: [node: Node, offset: number, index: number][] = [
    [label, label.childNodes.length, 1],
    [label, 0, 0],
    [leftGuard, 0, 0],
    [leftGuard, 1, 0],
    [rightGuard, 0, 1],
    [rightGuard, 1, 1],
  ];
  for (const [node, offset, index] of drops) {
    document.getSelection()?.collapse(node, offset);
    document.dispatchEvent(new Event("selectionchange"));
    expect(pill?.contains(document.getSelection()?.anchorNode ?? null)).toBe(false);
    expect(quill.getSelection()?.index).toBe(index);
  }
});
