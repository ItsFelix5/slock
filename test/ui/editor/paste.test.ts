import { expect, test } from "bun:test";
import { wireMarkdownAutoformat } from "../../../packages/ui/src/editor/markdownAutoformat";
import Quill from "../../../packages/ui/src/editor/quill";
import { wirePasteCapture } from "../../../packages/ui/src/editor/quillPaste";

const item = (text: string, indent: number) => [
  { insert: text },
  { attributes: indent ? { indent, list: "bullet" } : { list: "bullet" }, insert: "\n" },
];
const ITEMS = [...item("a", 0), ...item("b", 1), ...item("c", 2)];

function mount() {
  return new Quill(document.body.appendChild(document.createElement("div")), {
    formats: ["list", "indent"],
  });
}

function clipboard(quill: Quill, type: "copy" | "paste", data = new DataTransfer()) {
  quill.root.dispatchEvent(
    new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData: data }),
  );
  return data;
}

test("a copy ending inside an indented item pastes every level", () => {
  const quill = mount();
  quill.setContents(ITEMS);
  quill.setSelection(0, 5);
  const data = clipboard(quill, "copy");
  quill.setText("\n");
  quill.setSelection(0, 0);
  clipboard(quill, "paste", data);
  expect(quill.getContents().ops).toEqual(ITEMS);
});

test("pasted flat lists with indent attributes stay nested", () => {
  const quill = mount();
  const data = new DataTransfer();
  data.setData(
    "text/html",
    '<ul><li>a</li></ul><ul data-indent="1"><li>b</li></ul><ul data-indent="2"><li>c</li></ul>',
  );
  quill.setSelection(0, 0);
  clipboard(quill, "paste", data);
  expect(quill.getContents().ops).toEqual(ITEMS);
});

test("a pasted closing mark stays text instead of formatting like a typed one", () => {
  const quill = mount();
  wireMarkdownAutoformat(quill, false);
  quill.setText("_word\n");
  const data = new DataTransfer();
  data.setData("text/plain", "_");
  quill.setSelection(5, 0);
  clipboard(quill, "paste", data);
  expect(quill.getText()).toBe("_word_\n");
});

function pasteText(quill: Quill, text: string, html?: string) {
  const data = new DataTransfer();
  data.setData("text/plain", text);
  if (html) data.setData("text/html", html);
  quill.setSelection(0, 0);
  clipboard(quill, "paste", data);
}

function mountPasting() {
  const quill = new Quill(document.body.appendChild(document.createElement("div")), {
    formats: ["bold", "italic", "code", "link", "list", "indent", "blockquote", "code-block"],
  });
  wirePasteCapture(quill.container, quill, {});
  return quill;
}

test("pasted markdown becomes formatting and nested lists", () => {
  const quill = mountPasting();
  pasteText(quill, "**bold** and _it_\n- a\n  - b\n1. one\n> quoted");
  expect(quill.getContents().ops).toEqual([
    { attributes: { bold: true }, insert: "bold" },
    { insert: " and " },
    { attributes: { italic: true }, insert: "it" },
    { insert: "\na" },
    { attributes: { list: "bullet" }, insert: "\n" },
    { insert: "b" },
    { attributes: { indent: 1, list: "bullet" }, insert: "\n" },
    { insert: "one" },
    { attributes: { list: "ordered" }, insert: "\n" },
    { insert: "quoted" },
    { attributes: { blockquote: true }, insert: "\n" },
  ]);
});

test("ctrl+shift+v pastes markdown as typed", () => {
  const quill = mountPasting();
  quill.root.dispatchEvent(
    new KeyboardEvent("keydown", { bubbles: true, ctrlKey: true, key: "V", shiftKey: true }),
  );
  pasteText(quill, "**bold**\n- a");
  expect(quill.getText()).toBe("**bold**\n- a\n");
});

const CODE = [
  "function add(a, b) {",
  "  const sum = a + b;",
  "  return sum;",
  "}",
  "export const total = add(1, 2);",
].join("\n");

test("a pasted block of code becomes one code block", () => {
  const quill = mountPasting();
  pasteText(quill, CODE);
  expect(quill.getText()).toBe(`${CODE}\n`);
  expect(quill.getFormat(0, CODE.length)["code-block"]).toBeTruthy();
});

test("ctrl+shift+v pastes code as typed", () => {
  const quill = mountPasting();
  quill.root.dispatchEvent(
    new KeyboardEvent("keydown", { bubbles: true, ctrlKey: true, key: "V", shiftKey: true }),
  );
  pasteText(quill, CODE);
  expect(quill.getFormat(0)["code-block"]).toBeUndefined();
});

test("a short or prose paste is not turned into code", () => {
  const quill = mountPasting();
  pasteText(quill, "one line;\ntwo lines");
  expect(quill.getFormat(0)["code-block"]).toBeUndefined();
  pasteText(quill, "a\nb\nc\nd\ne\nf");
  expect(quill.getFormat(0)["code-block"]).toBeUndefined();
});

test("rendered html keeps its own conversion", () => {
  const quill = mountPasting();
  pasteText(quill, "**bold**", "<strong>**bold**</strong>");
  expect(quill.getText()).toBe("**bold**\n");
});
