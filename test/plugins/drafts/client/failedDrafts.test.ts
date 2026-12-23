import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Block } from "@slock/types";
import { flush } from "solid-js";
import type { FailedFiles } from "../../../../packages/plugins/src/drafts/client/failedDrafts";
import { ch } from "../../../support/slack";
import { blocks, createDraftWorld, mountComposer, mountReady, settle } from "./composerHarness";
import { fakeDraftServer } from "./fakeDraftServer";

let server: Awaited<ReturnType<typeof fakeDraftServer>>;

beforeEach(async () => {
  server = await fakeDraftServer();
});

afterEach(() => {
  server.restore();
});

type Composer = Awaited<ReturnType<typeof mountReady>>;

const noFiles: FailedFiles = { attached: [], saved: [] };
const texts = () => server.state.drafts.map((draft) => draft.blocks);

async function quiet(composer: Composer) {
  for (let i = 0; i < 3; i++) {
    await settle();
    flush();
    composer.env.advance(2000);
  }
  await settle();
  flush();
}

function fail(composer: Composer, text: string, files = noFiles) {
  return composer.failed.keep({
    blocks: blocks(text),
    channelId: ch("C1"),
    draft: undefined,
    files,
    threadTs: undefined,
    unfurl: [],
  });
}

async function send(composer: Composer) {
  const sending = composer.state.clearAfterSend({ clear: () => {} }, undefined, false);
  composer.setCurrent(blocks(""));
  await sending;
  await quiet(composer);
}

describe("a message that failed to send", () => {
  test("returns to an empty composer and is saved once", async () => {
    const composer = await mountReady("C1");
    expect(fail(composer, "lost")).toBe(true);
    await quiet(composer);
    expect(composer.current()).toEqual(blocks("lost"));
    expect(composer.state.failed()).toBe(true);
    expect(texts()).toEqual([blocks("lost")]);
    expect(composer.state.activeDraftId()).toBe(server.state.drafts[0]?.id);
    composer.dispose();
  });

  test("waits in drafts behind text that is already there", async () => {
    const composer = await mountReady("C1");
    composer.setCurrent(blocks("typing"));
    expect(fail(composer, "lost")).toBe(false);
    await quiet(composer);
    expect(composer.current()).toEqual(blocks("typing"));
    expect(composer.state.stack().map((entry) => entry.blocks)).toEqual([blocks("lost")]);
    expect(composer.state.failed()).toBe(true);
    expect(texts()).toHaveLength(2);
    composer.dispose();
  });

  test("shows up when its closed composer opens again", async () => {
    const world = createDraftWorld();
    const first = await mountReady("C1", world);
    first.dispose();
    await settle();
    fail(first, "lost");
    const again = mountComposer("C1", world);
    await quiet(again);
    expect(again.current()).toEqual(blocks("lost"));
    expect(again.state.failed()).toBe(true);
    expect(texts()).toEqual([blocks("lost")]);
    again.dispose();
  });

  test("does not take the place of an existing draft on reopening", async () => {
    const world = createDraftWorld();
    const first = await mountReady("C1", world);
    first.setCurrent(blocks("mine"));
    first.dispose();
    await settle();
    fail(first, "lost");
    await settle();
    const again = mountComposer("C1", world);
    await quiet(again);
    expect(again.current()).toEqual(blocks("mine"));
    expect(again.state.stack().map((entry) => entry.blocks)).toEqual([blocks("lost")]);
    again.dispose();
  });

  test("survives being offline and is saved on reconnect without a duplicate", async () => {
    const composer = await mountReady("C1");
    server.state.failSave = true;
    fail(composer, "lost");
    await quiet(composer);
    expect(composer.current()).toEqual(blocks("lost"));
    expect(server.state.drafts).toEqual([]);
    server.state.failSave = false;
    composer.failed.retry();
    await quiet(composer);
    expect(texts()).toEqual([blocks("lost")]);
    expect(composer.current()).toEqual(blocks("lost"));
    composer.setCurrent(blocks("lost, fixed"));
    await quiet(composer);
    expect(texts()).toEqual([blocks("lost, fixed")]);
    expect(composer.state.stack()).toEqual([]);
    composer.dispose();
  });

  test("stops being marked once it is edited", async () => {
    const composer = await mountReady("C1");
    fail(composer, "lost");
    await quiet(composer);
    composer.setCurrent(blocks("fixed"));
    await quiet(composer);
    expect(composer.state.failed()).toBe(false);
    composer.dispose();
  });

  test("leaves nothing behind once sent again, even if never saved", async () => {
    const composer = await mountReady("C1");
    server.state.failSave = true;
    fail(composer, "lost");
    await settle();
    flush();
    expect(composer.state.current()).toBeUndefined();
    server.state.failSave = false;
    await send(composer);
    expect(composer.state.failed()).toBe(false);
    expect(composer.store.drafts.C1).toBeUndefined();
    expect(server.state.drafts).toEqual([]);
    composer.dispose();
  });

  test("reuses the draft it was posted from", async () => {
    const composer = await mountReady("C1");
    composer.setCurrent(blocks("posted"));
    await quiet(composer);
    const draft = composer.state.current();
    await composer.state.clearAfterSend({ clear: () => {} }, draft?.id, false);
    composer.setCurrent(blocks(""));
    composer.failed.keep({
      blocks: blocks("posted"),
      channelId: ch("C1"),
      draft,
      files: noFiles,
      threadTs: undefined,
      unfurl: [],
    });
    await quiet(composer);
    expect(server.state.drafts.map((entry) => entry.id)).toEqual([draft?.id ?? ""]);
    expect(composer.current()).toEqual(blocks("posted"));
    composer.dispose();
  });

  test("stays in drafts when a new message is started", async () => {
    const composer = await mountReady("C1");
    fail(composer, "lost");
    await quiet(composer);
    await composer.state.saveAndStartNew();
    await quiet(composer);
    expect(composer.current()).toEqual([]);
    expect(composer.state.stack().map((entry) => entry.blocks)).toEqual([blocks("lost")]);
    expect(composer.state.failed()).toBe(true);
    composer.dispose();
  });

  test("hands its files back and stays marked until they are removed", async () => {
    const composer = await mountReady("C1");
    const files = { attached: [new File(["hi"], "a.txt")], saved: [] };
    fail(composer, "", files);
    await quiet(composer);
    expect(composer.restored).toEqual([files.attached]);
    expect(composer.state.failed()).toBe(true);
    expect(server.state.drafts).toEqual([]);

    composer.removeFiles();
    await quiet(composer);
    expect(composer.state.failed()).toBe(false);
    expect(composer.store.drafts.C1).toBeUndefined();
    composer.dispose();
  });

  test("keeps a message that has formatting but no text", async () => {
    const world = createDraftWorld();
    const composer = await mountReady("C1", world);
    const emptyList: Block[] = [
      {
        elements: [
          {
            elements: [{ elements: [], type: "rich_text_section" }],
            style: "bullet",
            type: "rich_text_list",
          },
        ],
        type: "rich_text",
      },
    ];
    composer.failed.keep({
      blocks: emptyList,
      channelId: ch("C1"),
      draft: undefined,
      files: noFiles,
      threadTs: undefined,
      unfurl: [],
    });
    await quiet(composer);
    composer.dispose();

    const reopened = await mountReady("C1", world);
    await quiet(reopened);
    expect(reopened.current()).toEqual(emptyList);
    expect(reopened.state.failed()).toBe(true);
    reopened.dispose();
  });
});
