import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { BlockKit } from "@slock/blockkit";
import type { Block } from "@slock/types";
import { render } from "@solidjs/web";
import { buildRichTextBlocks } from "../../../../packages/plugins/src/composer/client/lib/richTextBuild";
import { copyMessageElement } from "../../../../packages/plugins/src/message-links/client/api/messageClipboard";
import { handleMessageCopy } from "../../../../packages/plugins/src/message-links/client/messageCopy";
import { forAll } from "../../../support/core";
import { bootComposerHost, type ComposerFixture, mountComposer } from "./composerHarness";
import { editorState } from "./editorStates";

let composer: ComposerFixture;
const disposers: (() => void)[] = [];

beforeAll(async () => {
  await bootComposerHost();
  composer = await mountComposer();
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.querySelector(".message-list")?.remove();
});

afterAll(() => composer.dispose());

function showMessage(blocks: Block[]): HTMLElement {
  const list = document.createElement("div");
  list.className = "message-list";
  document.body.append(list);
  disposers.push(render(() => <BlockKit blocks={blocks} />, list));
  return list;
}

function copySelection(): DataTransfer {
  const data = new DataTransfer();
  handleMessageCopy(new ClipboardEvent("copy", { cancelable: true, clipboardData: data }));
  return data;
}

function copyWholeMessage(list: HTMLElement): DataTransfer {
  window.getSelection()?.selectAllChildren(list);
  return copySelection();
}

const item = (text: string, indent: number, list = "bullet") => [
  { insert: text },
  { attributes: indent ? { indent, list } : { list }, insert: "\n" },
];

describe("copy a rendered message and paste it into the composer", () => {
  test("the composer holds the message it was copied from", () => {
    forAll(
      (random) =>
        buildRichTextBlocks(editorState(random, { codeBlocks: false, emptyBlocks: false })),
      (blocks) => {
        const list = showMessage(blocks);
        const data = copyWholeMessage(list);
        composer.fill([]);
        composer.paste(data);
        expect(composer.blocks()).toEqual(blocks);
      },
      100,
    );
  });

  test("items selected inside one list keep their level and number", () => {
    const list = showMessage(
      buildRichTextBlocks(["a", "b", "c"].flatMap((text) => item(text, 1, "ordered"))),
    );
    const [, second, third] = list.querySelectorAll("li");
    if (!(second && third)) throw new Error("the list did not render");
    const range = document.createRange();
    range.setStart(second, 0);
    range.setEnd(third, third.childNodes.length);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    expect(
      JSON.parse(copySelection().getData("application/x-slock-blocks"))[0].elements[0],
    ).toMatchObject({ indent: 1, offset: 1, style: "ordered" });
  });

  test("copying one message as text copies what selecting it does", () => {
    const list = showMessage(buildRichTextBlocks([...item("a", 0), ...item("b", 1)]));
    const selected = copyWholeMessage(list);
    window.getSelection()?.removeAllRanges();
    const data = new DataTransfer();
    document.execCommand = () =>
      !document.dispatchEvent(
        new ClipboardEvent("copy", { cancelable: true, clipboardData: data }),
      );
    expect(copyMessageElement(list)).toBe(true);
    for (const type of ["text/plain", "text/html", "application/x-slock-blocks"])
      expect(data.getData(type)).toBe(selected.getData(type));
  });

  test("sending the pasted copy posts the same blocks", async () => {
    const blocks = buildRichTextBlocks([
      { insert: "hello " },
      { attributes: { bold: true }, insert: "world" },
      { insert: " and " },
      { insert: { mention: { id: "U1", kind: "user", name: "ann" } } },
      { insert: "\nquoted\n", attributes: undefined },
    ]);
    const data = copyWholeMessage(showMessage(blocks));
    composer.fill([]);
    composer.paste(data);
    expect((await composer.send()).blocks).toEqual(blocks);
  });
});
