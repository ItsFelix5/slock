import { expect, test } from "bun:test";
import { searchResults } from "../../../../packages/plugins/src/search/server/messages";

test("highlight markers become a list of terms and leave the text clean", () => {
  const [result] = searchResults([
    {
      channel: { id: "C1" },
      messages: [{ text: "a cat and a dog", ts: "1.0" }],
    },
  ]);
  expect(result).toMatchObject({ highlights: ["cat", "dog"], text: "a cat and a dog" });
});

test("a run Slack sends without text becomes empty instead of crashing the renderer", () => {
  const blocks = JSON.parse(
    '[{"type":"rich_text","elements":[{"type":"rich_text_section","elements":[{"type":"text","text":null},{"type":"text","text":"kept"}]}]}]',
  );
  const [result] = searchResults([
    { channel: { id: "C1", name: "general" }, messages: [{ blocks, ts: "1.0" }] },
  ]);
  expect(result?.blocks).toMatchObject([
    { elements: [{ elements: [{ text: "" }, { text: "kept" }] }] },
  ]);
});
