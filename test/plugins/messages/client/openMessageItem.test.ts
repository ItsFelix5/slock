import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { openMessageItem } from "../../../../packages/plugins/src/messages/client/openMessageItem";

const rects = spyOn(Element.prototype, "getClientRects").mockImplementation(() =>
  Object.assign([new DOMRect()], { item: () => null }),
);
const clicked: string[] = [];

afterEach(() => {
  document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
  clicked.length = 0;
  document.body.replaceChildren();
});

afterAll(() => rects.mockRestore());

function row(body: string) {
  document.body.innerHTML = `<div class="message-row"><div class="message-body">${body}</div></div>`;
  for (const element of document.querySelectorAll<HTMLElement>("[id]"))
    element.addEventListener("click", () => clicked.push(element.id));
  return document.body.firstElementChild ?? document.body;
}

const hintCount = () => document.querySelectorAll(".key-hint").length;

test("opens a lone mention directly", () => {
  openMessageItem(row(`<span class="bk-mention" id="sam" tabindex="0">@sam</span>`));

  expect(clicked).toEqual(["sam"]);
  expect(hintCount()).toBe(0);
});

test("hints every item once per URL, skipping the author and file title", () => {
  openMessageItem(
    row(`
      <div class="message-meta"><a href="/author">Sam</a></div>
      <a href="/doc">doc</a>
      <a href="/doc">doc preview</a>
      <div class="media-frame-toggle"><a href="/file">photo.png</a></div>
      <button class="zoomable-image-trigger"></button>
    `),
  );

  expect(hintCount()).toBe(2);
  expect(clicked).toEqual([]);
});
