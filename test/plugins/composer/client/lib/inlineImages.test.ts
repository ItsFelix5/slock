import { describe, expect, test } from "bun:test";
import type { Block } from "@slock/types";
import type { DeltaOp } from "../../../../../packages/plugins/src/composer/client/lib/deltaLines";
import {
  fileKey,
  inlineImageKeys,
  isInlinable,
  splitInline,
  withoutPendingImages,
} from "../../../../../packages/plugins/src/composer/client/lib/inlineImages";
import { buildRichTextBlocks } from "../../../../../packages/plugins/src/composer/client/lib/richTextBuild";
import { richTextDeltaOps } from "../../../../../packages/plugins/src/composer/client/lib/richTextLoad";

const photo = new File(["a"], "photo.png", { type: "image/png" });
const other = new File(["b"], "other.png", { type: "image/png" });
const pending = (file: File): DeltaOp => ({
  insert: { inlineImage: { key: fileKey(file), name: file.name, src: "blob:x" } },
});

const ops: DeltaOp[] = [{ insert: "before\n" }, pending(photo), { insert: "after\n" }];

describe("inline images", () => {
  test("a pending image splits the text into three blocks", () => {
    const blocks = buildRichTextBlocks(ops);
    expect(blocks.map((b) => b.type)).toEqual(["rich_text", "image", "rich_text"]);
    expect(blocks[1]).toEqual({ alt_text: "photo.png", block_id: fileKey(photo), type: "image" });
  });

  test("a saved image becomes a slack_file block", () => {
    const saved: DeltaOp = {
      insert: { inlineImage: { id: "F1", name: "a.png", src: "https://x" } },
    };
    expect(buildRichTextBlocks([saved, { insert: "\n" }])).toContainEqual({
      alt_text: "a.png",
      slack_file: { id: "F1" },
      type: "image",
    });
  });

  test("an edited message loads its images back into the editor", () => {
    const block: Block = {
      alt_text: "a.png",
      image_url: "https://files.example/a.png",
      slack_file: { id: "F1" },
      type: "image",
    };
    expect(richTextDeltaOps([block])[0]).toEqual({
      insert: { inlineImage: { id: "F1", name: "a.png", src: "https://files.example/a.png" } },
    });
  });

  test("keys come from the editor contents", () => {
    expect([...inlineImageKeys(ops)]).toEqual([fileKey(photo)]);
  });

  test("only the placed file leaves the attachment list", () => {
    const { attached, inline } = splitInline(buildRichTextBlocks(ops), [photo, other]);
    expect(inline).toEqual([photo]);
    expect(attached).toEqual([other]);
  });

  test("draft blocks drop pending images only", () => {
    const blocks: Block[] = buildRichTextBlocks(ops);
    expect(withoutPendingImages(blocks).map((b) => b.type)).toEqual(["rich_text", "rich_text"]);
  });

  test("only png, jpeg and gif can go inline", () => {
    const named = (type: string) => new File(["a"], "a", { type });
    expect(["image/png", "image/jpeg", "image/gif"].every((t) => isInlinable(named(t)))).toBe(true);
    expect(isInlinable(named("image/webp"))).toBe(false);
    expect(isInlinable(named("video/mp4"))).toBe(false);
  });
});
