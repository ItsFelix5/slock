import { expect, test } from "bun:test";
import { writeMessageClipboard } from "../../../../../packages/plugins/src/message-links/client/api/messageClipboard";

test("copied messages carry no pronouns, action buttons or icons", () => {
  const container = document.createElement("div");
  container.innerHTML = `
    <div class="message-meta"><span>Ada</span><span>14:44</span><span class="pronouns">she/her</span></div>
    <div><svg viewBox="0 0 20 20"><path d="M0 0"/></svg>hello</div>
    <div class="message-hover-actions"><div><button><svg></svg></button></div></div>`;
  const data = new DataTransfer();

  expect(writeMessageClipboard(data, container)).toBe(true);
  expect(data.getData("text/html")).not.toMatch(/she\/her|<svg|<button/);
  expect(data.getData("text/plain")).toContain("Ada 14:44");
  expect(data.getData("text/plain")).not.toContain("she/her");
  expect(data.getData("application/x-slock-blocks")).not.toContain("she/her");
});
