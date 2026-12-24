import { describe, expect, test } from "bun:test";
import { BASE_FORMATS, EXTENDED_FORMATS } from "../../../../packages/ui/src/editor/formats";
import { markdownToOps } from "../../../../packages/ui/src/editor/markdownPaste";
import { copyPayload, semanticHtml } from "../../../../packages/ui/src/editor/prose/htmlCopy";
import { htmlToOps } from "../../../../packages/ui/src/editor/prose/htmlPaste";
import type { Op } from "../../../../packages/ui/src/editor/prose/opList";
import { mountProse } from "../../../support/prose";

const FORMATS = [...BASE_FORMATS, ...EXTENDED_FORMATS];
const mount = (ops: Op[] = []) => mountProse(ops, { extended: true, formats: FORMATS });
const SUPPORT = { blocks: true, codeBlocks: true, headers: false };

function clipboard(
  editor: ReturnType<typeof mount>,
  type: "copy" | "cut" | "paste",
  data = new DataTransfer(),
) {
  editor.root.dispatchEvent(
    new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData: data }),
  );
  return data;
}

describe("htmlToOps", () => {
  test("inline formats and lists", () => {
    expect(
      htmlToOps("<p><b>bold</b> and <i>italic</i></p><ul><li>a</li><li>b</li></ul>", false),
    ).toEqual([
      { attributes: { bold: true }, insert: "bold" },
      { insert: " and " },
      { attributes: { italic: true }, insert: "italic" },
      { insert: "\na" },
      { attributes: { list: "bullet" }, insert: "\n" },
      { insert: "b" },
      { attributes: { list: "bullet" }, insert: "\n" },
    ]);
  });

  test("headings become plain lines unless kept", () => {
    expect(htmlToOps("<h2>Title</h2><p>body</p>", false)).toEqual([{ insert: "Title\nbody" }]);
  });
});

describe("markdownToOps", () => {
  test("lists, quotes and fences", () => {
    expect(markdownToOps("- a\n  - b\n> q\n```\ncode\n```", SUPPORT)).toEqual([
      { insert: "a" },
      { attributes: { list: "bullet" }, insert: "\n" },
      { insert: "b" },
      { attributes: { indent: 1, list: "bullet" }, insert: "\n" },
      { insert: "q" },
      { attributes: { blockquote: true }, insert: "\n" },
      { insert: "code" },
      { attributes: { "code-block": true }, insert: "\n" },
    ]);
  });

  test("a trailing plain newline is dropped", () => {
    expect(markdownToOps("hello\n", SUPPORT)).toEqual([{ insert: "hello" }]);
  });
});

describe("copy", () => {
  test("plain text keeps the mrkdwn markers and list dashes", () => {
    const { text } = copyPayload([
      { attributes: { bold: true }, insert: "hey" },
      { insert: "\n" },
      { insert: "item" },
      { attributes: { list: "bullet" }, insert: "\n" },
    ]);
    expect(text).toBe("**hey**\n- item");
  });

  test("html wraps formats", () => {
    expect(
      semanticHtml([{ attributes: { bold: true }, insert: "hey" }, { insert: "\n" }]),
    ).toContain("<strong>hey</strong>");
  });
});

describe("clipboard events", () => {
  test("copy then paste restores the same ops, nested lists included", () => {
    const ops: Op[] = [
      { insert: "a" },
      { attributes: { list: "bullet" }, insert: "\n" },
      { insert: "b" },
      { attributes: { indent: 1, list: "bullet" }, insert: "\n" },
      { attributes: { bold: true }, insert: "c" },
      { attributes: { indent: 2, list: "bullet" }, insert: "\n" },
    ];
    const editor = mount(ops);
    editor.setSelection(0, editor.getLength() - 1, "user");
    const data = clipboard(editor, "copy");
    editor.setOps([{ insert: "\n" }]);
    editor.setSelection(0, 0, "user");
    clipboard(editor, "paste", data);
    expect(editor.getOps()).toEqual(ops);
  });

  test("cut removes the selection", () => {
    const editor = mount([{ insert: "hello world\n" }]);
    editor.setSelection(0, 6, "user");
    const data = clipboard(editor, "cut");
    expect(data.getData("text/plain")).toBe("hello ");
    expect(editor.getText()).toBe("world\n");
  });

  test("pasting a URL over selected text links it", () => {
    const editor = mount([{ insert: "docs\n" }]);
    editor.setSelection(0, 4, "user");
    const data = new DataTransfer();
    data.setData("text/plain", "https://example.com/a");
    clipboard(editor, "paste", data);
    expect(editor.getOps()).toEqual([
      { attributes: { link: "https://example.com/a" }, insert: "docs" },
      { insert: "\n" },
    ]);
  });

  test("pasting inside a code block stays plain text", () => {
    const editor = mount([{ insert: "x" }, { attributes: { "code-block": true }, insert: "\n" }]);
    editor.setSelection(1, 0, "user");
    const data = new DataTransfer();
    data.setData("text/html", "<b>bold</b>");
    data.setData("text/plain", "bold");
    clipboard(editor, "paste", data);
    expect(editor.getOps()).toEqual([
      { insert: "xbold" },
      { attributes: { "code-block": true }, insert: "\n" },
    ]);
  });
});

describe("placeholder", () => {
  test("is shown only while the document is one empty line", () => {
    const editor = mount();
    expect(editor.root.classList.contains("is-blank")).toBe(true);
    editor.insertText(0, "a", undefined, "user");
    expect(editor.root.classList.contains("is-blank")).toBe(false);
  });
});
