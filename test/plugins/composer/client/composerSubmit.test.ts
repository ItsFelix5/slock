import { beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import { parseChannelId, parseFileId, parseTs } from "@slock/slack";
import type { SlackFile } from "@slock/types";
import { createRoot, flush } from "solid-js";
import type { SentMessage } from "../../../../packages/plugins/src/composer/client/api";
import { createComposerSubmitHandler } from "../../../../packages/plugins/src/composer/client/composerSubmit";
import type { ComposerProps } from "../../../../packages/plugins/src/composer/client/composerTypes";
import type { DeltaOp } from "../../../../packages/plugins/src/composer/client/lib/deltaLines";
import {
  createPendingFileState,
  createPendingFilesStore,
} from "../../../../packages/plugins/src/composer/client/lib/pendingFiles";
import { partialService } from "../../../support/core";

const sent: string[] = [];
const sentFiles: string[] = [];
const flashed: string[] = [];
const afterSent: SentMessage[] = [];
const postedDrafts: unknown[] = [];
const cleared: (string | undefined)[] = [];

beforeAll(async () => {
  const host = createHost({ reactive: solidReactive });
  setHost(host);
  await host.register(
    {
      id: "messages",
      setup: (ctx) =>
        ctx.provide(
          "messages",
          partialService<Services["messages"]>({
            sendFiles: (_channel, files, _saved, _upload, _thread, comment) => {
              sentFiles.push(`${comment} ${files.map((file) => file.name).join()}`);
              return Promise.resolve();
            },
            sendMessage: (_channel, text, _unfurl, _thread, _blocks, draft) => {
              postedDrafts.push(draft);
              sent.push(text);
              return Promise.resolve(parseTs("5.000"));
            },
          }),
        ),
    },
    {
      id: "composer",
      setup: (ctx) =>
        ctx.provide("composer", {
          cleanPastedLinks: () => true,
          pendingFiles: createPendingFilesStore(),
        }),
    },
    {
      id: "feedback",
      setup: (ctx) =>
        ctx.provide(
          "feedback",
          partialService<Services["feedback"]>({
            flash: (_key, message) => {
              flashed.push(message);
            },
          }),
        ),
    },
    {
      id: "after-send",
      setup: (ctx) => {
        ctx.add("composer.afterSend", (message) => void afterSent.push(message));
        ctx.add("composer.afterSend", () => {
          throw new Error("hook failed");
        });
      },
    },
    {
      id: "slash-commands",
      setup: (ctx) =>
        ctx.provide(
          "slash-commands",
          partialService<Services["slash-commands"]>({
            handleSlashCommand: () => Promise.resolve({ handled: false, succeeded: false }),
          }),
        ),
    },
  );
});

beforeEach(() => {
  sent.length = 0;
  cleared.length = 0;
  postedDrafts.length = 0;
  sentFiles.length = 0;
  flashed.length = 0;
  afterSent.length = 0;
});

const atChannel: DeltaOp = {
  insert: { mention: { id: "channel", kind: "special", name: "channel" } },
};
const savedFile: SlackFile = {
  id: parseFileId("F1"),
  isImage: false,
  name: "old.txt",
  urlPrivate: "",
};

function mountHandler({
  editing,
  mentions = [],
  saved = [],
  text: initialText = "hello\n",
}: {
  editing?: ComposerProps["editing"];
  mentions?: DeltaOp[];
  saved?: SlackFile[];
  text?: string;
} = {}) {
  let text = initialText;
  let releasePreviews = () => {};
  const previewsDone = new Promise<void>((resolve) => {
    releasePreviews = resolve;
  });
  const editor = {
    getOps: () => [...mentions, { insert: text }],
    setOps: (ops: { insert: unknown }[]) => {
      text = typeof ops[0]?.insert === "string" ? ops[0].insert : "";
    },
  };
  const pendingFiles = createRoot(() =>
    createPendingFileState({
      attached: () => 0,
      disabled: () => false,
      draftKey: () => "C1",
      feedbackKey: () => "C1",
      store: createPendingFilesStore(),
    }),
  );
  const handler = createComposerSubmitHandler({
    channelId: () => parseChannelId("C1"),
    clearDraftAfterSend: (postedDraftId) => {
      cleared.push(postedDraftId);
      return Promise.resolve();
    },
    draft: () => ({ clientMsgId: "cm1", id: "D1" }),
    editing: () => editing,
    existingFiles: () => saved,
    feedbackKey: () => "k",
    getEditor: () => editor,
    keepFailed: () => false,
    linkPreviews: {
      urlsToSend: async () => {
        await previewsDone;
        return [];
      },
    },
    onSent: () => {},
    pendingFiles,
    removedAttachmentIds: () => [],
    replyTo: () => undefined,
    sending: () => false,
    setExistingFiles: () => {},
    setSending: () => {},
    threadTs: () => undefined,
  });
  return { handler, pendingFiles, releasePreviews };
}

const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

describe("pressing Enter twice while link previews load", () => {
  test("sends the message once", async () => {
    const { handler, releasePreviews } = mountHandler();
    const first = handler();
    const second = handler();
    releasePreviews();
    await Promise.all([first, second]);
    await settle();
    expect(sent).toEqual(["hello"]);
    expect(cleared).toEqual(["D1"]);
    expect(postedDrafts).toEqual([{ clientMsgId: "cm1", id: "D1" }]);
  });

  test("the next message sends after the first finished", async () => {
    const { handler, releasePreviews } = mountHandler();
    releasePreviews();
    await handler();
    await settle();
    expect(sent).toEqual(["hello"]);
    await handler();
    await settle();
    expect(sent).toEqual(["hello"]);
  });
});

describe("after send", () => {
  test("hooks get the confirmed ts and a failing hook does not fail the send", async () => {
    const logged = spyOn(console, "error").mockImplementation(() => {});
    const { handler, releasePreviews } = mountHandler();
    releasePreviews();
    await handler();
    await settle();
    logged.mockRestore();
    expect(afterSent).toEqual([
      { channelId: parseChannelId("C1"), text: "hello", threadTs: undefined, ts: parseTs("5.000") },
    ]);
    expect(flashed).toEqual([]);
  });
});

describe("files with a link", () => {
  test("send as one file message", async () => {
    const { handler, pendingFiles, releasePreviews } = mountHandler({
      text: "see https://example.com\n",
    });
    pendingFiles.add([new File(["hi"], "a.png")]);
    flush();
    releasePreviews();
    await handler();
    await settle();
    expect(sentFiles).toEqual(["see https://example.com a.png"]);
    expect(sent).toEqual([]);
  });
});

describe("@channel with files", () => {
  test("goes through the relay upload", async () => {
    const { handler, pendingFiles, releasePreviews } = mountHandler({ mentions: [atChannel] });
    pendingFiles.add([new File(["hi"], "a.txt")]);
    flush();
    releasePreviews();
    await handler();
    await settle();
    expect(sentFiles).toEqual(["@channelhello a.txt"]);
    expect(sent).toEqual([]);
  });

  test("refuses saved files the relay cannot attach", async () => {
    const { handler, releasePreviews } = mountHandler({
      mentions: [atChannel],
      saved: [savedFile],
    });
    releasePreviews();
    await handler();
    await settle();
    expect(flashed).toHaveLength(1);
    expect(sent).toEqual([]);
  });

  test("refuses new files on an edit that cannot take them", async () => {
    let saves = 0;
    const { handler, pendingFiles } = mountHandler({
      editing: {
        newFilesError: "no new files",
        onCancel: () => {},
        onSave: () => Promise.resolve(++saves > 0),
      },
    });
    pendingFiles.add([new File(["hi"], "a.txt")]);
    flush();
    await handler();
    expect(flashed).toEqual(["no new files"]);
    expect(saves).toBe(0);
  });
});
