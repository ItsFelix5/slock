import { describe, expect, test } from "bun:test";
import "../../../packages/ui/src/editor/DividerBlot";
import Quill, { Delta } from "../../../packages/ui/src/editor/quill";
import { quillKeyboardBindings } from "../../../packages/ui/src/editor/quillKeyboard";

function mount(formats = ["blockquote", "list"]) {
  const quill: Quill = new Quill(document.body.appendChild(document.createElement("div")), {
    formats,
    modules: {
      history: true,
      keyboard: { bindings: quillKeyboardBindings(() => quill, formats, false) },
    },
  });
  quill.setText("item\n");
  return quill;
}

function press(quill: Quill, index: number, key: string) {
  quill.setSelection(index, 0);
  quill.root.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key }));
}

const line = (attributes: Record<string, unknown>) => [
  { insert: "item" },
  { attributes, insert: "\n" },
];
const quote = line({ blockquote: true });
const list = line({ list: "bullet" });
const quotedItem = line({ blockquote: true, list: "bullet" });

describe("quoted lists", () => {
  test("quoting a list item keeps the list, and unquoting keeps it too", () => {
    const quill = mount();
    quill.formatLine(0, 1, "list", "bullet", "user");

    quill.formatLine(0, 1, "blockquote", true, "user");
    expect(quill.getContents().ops).toEqual(quotedItem);

    quill.formatLine(0, 1, "blockquote", false, "user");
    expect(quill.getContents().ops).toEqual(list);
  });

  test("listing a quote keeps the quote, and unlisting keeps it too", () => {
    const quill = mount();
    quill.formatLine(0, 1, "blockquote", true, "user");

    quill.formatLine(0, 1, "list", "bullet", "user");
    expect(quill.getContents().ops).toEqual(quotedItem);

    quill.formatLine(0, 1, "list", "ordered", "user");
    expect(quill.getContents().ops).toEqual(line({ blockquote: true, list: "ordered" }));

    quill.formatLine(0, 1, "list", false, "user");
    expect(quill.getContents().ops).toEqual(quote);
  });

  test("undo and redo restore any pair of line shapes", () => {
    const shapes = [[{ insert: "item\n" }], quote, list, quotedItem];
    for (const from of shapes) {
      for (const to of shapes) {
        const quill = mount();
        quill.setContents(new Delta(from));
        quill.history.clear();
        quill.setContents(new Delta(to), "user");

        quill.history.undo();
        expect(quill.getContents().ops).toEqual(from);
        quill.history.redo();
        expect(quill.getContents().ops).toEqual(to);
      }
    }
  });

  test("typing a list prefix inside a quote makes a quoted item", () => {
    const quill = mount();
    quill.setContents(
      new Delta([{ insert: "-" }, { attributes: { blockquote: true }, insert: "\n" }]),
    );
    press(quill, 1, " ");
    expect(quill.getContents().ops).toEqual([
      { attributes: { blockquote: true, list: "bullet" }, insert: "\n" },
    ]);
  });

  test("enter continues the quoted list, and empty items leave it", () => {
    const quill = mount();
    quill.setContents(new Delta(quotedItem));

    press(quill, 4, "Enter");
    expect(quill.getContents().ops).toEqual([
      { insert: "item" },
      { attributes: { blockquote: true, list: "bullet" }, insert: "\n\n" },
    ]);

    press(quill, 5, "Enter");
    press(quill, 5, "Enter");
    expect(quill.getContents().ops.at(-1)).toEqual({ insert: "\n" });
  });

  test("pasted bordered lists stay quoted", () => {
    const delta = mount().clipboard.convert({ html: '<ul class="quote-bar"><li>a</li></ul>' });
    expect(delta.ops).toEqual([
      { attributes: { blockquote: true, list: "bullet" }, insert: "a\n" },
    ]);
  });

  test("copying keeps the quote in the text and the html", () => {
    const quill = mount();
    quill.setContents(
      new Delta([...quotedItem, { insert: "b" }, { attributes: { list: "bullet" }, insert: "\n" }]),
    );
    const { html, text } = quill.clipboard.onCopy({ index: 0, length: 7 }, false);
    expect(text).toBe("> - item\n- b");
    expect(quill.clipboard.convert({ html }).ops).toEqual([
      { attributes: { blockquote: true, list: "bullet" }, insert: "item\n" },
      { attributes: { list: "bullet" }, insert: "b\n" },
    ]);
  });

  test("editors without quotes never get them", () => {
    const quill = mount(["list"]);
    quill.formatLine(0, 1, "list", "bullet", "user");
    quill.formatLine(0, 1, "blockquote", true, "user");
    expect(quill.getContents().ops).toEqual(list);
  });
});
