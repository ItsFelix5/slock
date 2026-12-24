import { describe, expect, test } from "bun:test";
import { BASE_FORMATS } from "../../../packages/ui/src/editor/formats";
import Quill, { type Op } from "../../../packages/ui/src/editor/quill";
import { quillKeyboardBindings } from "../../../packages/ui/src/editor/quillKeyboard";

function mount(ops: Op[]) {
  const quill: Quill = new Quill(document.body.appendChild(document.createElement("div")), {
    formats: BASE_FORMATS,
    modules: { keyboard: { bindings: quillKeyboardBindings(() => quill, BASE_FORMATS, false) } },
  });
  quill.setContents(ops);
  return quill;
}

function press(quill: Quill, key: string) {
  quill.root.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key }));
}

describe("leaving a tag", () => {
  test("right arrow at the end of a tag stops the tag once", () => {
    const quill = mount([{ attributes: { tag: "blue" }, insert: "tag" }, { insert: "\n" }]);
    quill.setSelection(3, 0);
    expect(quill.getFormat().tag).toBe("blue");
    press(quill, "ArrowRight");
    expect(quill.getFormat().tag).toBeFalsy();
    press(quill, "ArrowRight");
    expect(quill.getFormat().tag).toBeFalsy();
  });

  test("left arrow at the start of a tag on the first line stops the tag", () => {
    const quill = mount([{ attributes: { tag: "blue" }, insert: "tag" }, { insert: "\n" }]);
    quill.setSelection(0, 0);
    expect(quill.getFormat().tag).toBe("blue");
    press(quill, "ArrowLeft");
    expect(quill.getFormat().tag).toBeFalsy();
  });

  test("arrows inside a tag leave it alone", () => {
    const quill = mount([{ attributes: { tag: "blue" }, insert: "tag" }, { insert: "\n" }]);
    quill.setSelection(1, 0);
    press(quill, "ArrowRight");
    expect(quill.getFormat().tag).toBe("blue");
  });
});
