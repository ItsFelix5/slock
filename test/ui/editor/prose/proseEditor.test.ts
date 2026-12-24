import { describe, expect, test } from "bun:test";
import { BASE_FORMATS, EXTENDED_FORMATS } from "../../../../packages/ui/src/editor/formats";
import type { Op } from "../../../../packages/ui/src/editor/prose/opList";
import { mountProse, pressKey, typeText } from "../../../support/prose";

const FORMATS = [...BASE_FORMATS, ...EXTENDED_FORMATS];
const mount = (ops: Op[] = []) => mountProse(ops, { extended: true, formats: FORMATS });

const item = (text: string, attributes: Record<string, unknown> = {}): Op[] => [
  { insert: text },
  { attributes: { list: "bullet", ...attributes }, insert: "\n" },
];

describe("ops round trip", () => {
  test("formatted text, lists, headers and embeds come back unchanged", () => {
    const ops: Op[] = [
      { insert: "plain " },
      { attributes: { bold: true, italic: true }, insert: "both" },
      { insert: " " },
      { attributes: { link: "https://example.com" }, insert: "link" },
      { insert: "\none" },
      { attributes: { list: "bullet" }, insert: "\n" },
      ...item("two", { indent: 1 }),
      { insert: "Title" },
      { attributes: { header: 2 }, insert: "\n" },
      { insert: { divider: true } },
      { insert: "quote" },
      { attributes: { blockquote: true }, insert: "\n" },
      { insert: "const a = 1" },
      { attributes: { "code-block": true }, insert: "\n" },
    ];
    const editor = mount(ops);
    expect(editor.getOps()).toEqual(ops);
  });

  test("an empty editor is one line", () => {
    const editor = mount();
    expect(editor.getOps()).toEqual([{ insert: "\n" }]);
    expect(editor.getLength()).toBe(1);
  });

  test("a block embed counts as one index", () => {
    const editor = mountProse(
      [{ insert: "a\n" }, { insert: { divider: true } }, { insert: "b\n" }],
      {
        formats: ["divider"],
      },
    );
    expect(editor.getLength()).toBe(5);
    expect(editor.getText()).toBe("a\nb\n");
  });
});

describe("edits", () => {
  test("replaceOps returns the end index and selects it", () => {
    const editor = mount([{ insert: "hello\n" }]);
    const end = editor.replaceOps(5, 0, [{ attributes: { bold: true }, insert: " world" }]);
    expect(end).toBe(11);
    expect(editor.getSelection()).toEqual({ index: 11, length: 0 });
    expect(editor.getOps()).toEqual([
      { insert: "hello" },
      { attributes: { bold: true }, insert: " world" },
      { insert: "\n" },
    ]);
  });

  test("formatText toggles an inline format on a range", () => {
    const editor = mount([{ insert: "hello\n" }]);
    editor.formatText(0, 5, { bold: true }, "user");
    expect(editor.getFormat(2).bold).toBe(true);
    editor.formatText(0, 5, { bold: false }, "user");
    expect(editor.getFormat(2).bold).toBeFalsy();
  });

  test("silent changes do not notify listeners", () => {
    const editor = mount([{ insert: "a\n" }]);
    const sources: string[] = [];
    editor.onChange((source) => sources.push(source));
    editor.insertText(1, "b", undefined, "silent");
    editor.insertText(2, "c", undefined, "user");
    expect(sources).toEqual(["user"]);
    expect(editor.getText()).toBe("abc\n");
  });
});

describe("keys", () => {
  test("Enter in a list item starts another item, Enter on an empty one leaves the list", () => {
    const editor = mount(item("one"));
    editor.setSelection(3, 0);
    pressKey(editor, "Enter");
    expect(editor.getOps()).toEqual([
      { insert: "one" },
      { attributes: { list: "bullet" }, insert: "\n\n" },
    ]);
    pressKey(editor, "Enter");
    expect(editor.getOps()).toEqual([...item("one"), { insert: "\n" }]);
  });

  test("Backspace at the start of a list item removes the list format", () => {
    const editor = mount(item("one"));
    editor.setSelection(0, 0);
    pressKey(editor, "Backspace");
    expect(editor.getOps()).toEqual([{ insert: "one\n" }]);
  });

  test("Backspace at the start of a header drops the header", () => {
    const editor = mount([{ insert: "Title" }, { attributes: { header: 1 }, insert: "\n" }]);
    editor.setSelection(0, 0);
    pressKey(editor, "Backspace");
    expect(editor.getOps()).toEqual([{ insert: "Title\n" }]);
  });

  test("Tab indents a list item and Shift+Tab outdents it", () => {
    const editor = mount(item("one"));
    editor.setSelection(1, 0);
    pressKey(editor, "Tab");
    expect(editor.getOps()).toEqual(item("one", { indent: 1 }));
    pressKey(editor, "Tab", { shift: true });
    expect(editor.getOps()).toEqual(item("one"));
  });

  test("Ctrl+Z undoes and both Ctrl+Y and Ctrl+Shift+Z redo", () => {
    const editor = mount([{ insert: "\n" }]);
    typeText(editor, "one");
    editor.endHistoryGroup();
    typeText(editor, " two");
    pressKey(editor, "z", { mod: true });
    expect(editor.getText()).toBe("one\n");
    pressKey(editor, "y", { mod: true });
    expect(editor.getText()).toBe("one two\n");
    pressKey(editor, "z", { mod: true });
    pressKey(editor, "z", { mod: true, shift: true });
    expect(editor.getText()).toBe("one two\n");
  });

  test("Shift+Enter in a code block keeps it a code block", () => {
    const editor = mount([{ insert: "a" }, { attributes: { "code-block": true }, insert: "\n" }]);
    editor.setSelection(1, 0);
    pressKey(editor, "Enter", { shift: true });
    expect(editor.getOps()).toEqual([
      { insert: "a" },
      { attributes: { "code-block": true }, insert: "\n\n" },
    ]);
  });
});

describe("autoformat", () => {
  test("typing '- ' starts a bullet list", () => {
    const editor = mount();
    typeText(editor, "- one");
    expect(editor.getOps()).toEqual(item("one"));
  });

  test("typing '1. ' starts an ordered list", () => {
    const editor = mount();
    typeText(editor, "1. one");
    expect(editor.getOps()).toEqual(item("one", { list: "ordered" }));
  });

  test("typing '> ' starts a quote", () => {
    const editor = mount();
    typeText(editor, "> hi");
    expect(editor.getOps()).toEqual([
      { insert: "hi" },
      { attributes: { blockquote: true }, insert: "\n" },
    ]);
  });

  test("typing *bold* marks the word", () => {
    const editor = mount();
    typeText(editor, "*bold* ");
    expect(editor.getOps()).toEqual([
      { attributes: { bold: true }, insert: "bold" },
      { insert: " \n" },
    ]);
  });

  test("a typed URL becomes a link once a space follows", () => {
    const editor = mount();
    typeText(editor, "see https://example.com now");
    expect(editor.getOps()).toEqual([
      { insert: "see " },
      { attributes: { link: "https://example.com" }, insert: "https://example.com" },
      { insert: " now\n" },
    ]);
  });
});

test("Escape is left for the app shortcuts", () => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" });
  Object.defineProperty(event, "keyCode", { value: 27 });
  mount().root.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
});
