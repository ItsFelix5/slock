import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import { parseChannelId } from "@slock/slack";
import type { Block } from "@slock/types";
import type { ProseEditor } from "@slock/ui/editor/prose";
import { render } from "@solidjs/web";
import type { ComposerProps } from "../../../../packages/plugins/src/composer/client/composerTypes";
import {
  type DeltaOp,
  mrkdwnText,
} from "../../../../packages/plugins/src/composer/client/lib/deltaLines";
import { buildRichTextBlocks } from "../../../../packages/plugins/src/composer/client/lib/richTextBuild";
import Composer from "../../../../packages/plugins/src/composer/client/views/Composer";
import { createFakeEnv } from "../../../support/core";
import { type Modifiers, pressKey, typeText } from "../../../support/prose";
import { fakeDraftServer } from "../../drafts/client/fakeDraftServer";
import { composerServices, editorIn, type Outbox, type SentMessage } from "./composerServices";

export interface ComposerFixture {
  editor: ProseEditor;
  sent: SentMessage[];
  server: Awaited<ReturnType<typeof fakeDraftServer>>;
  blocks(): Block[];
  copy(): DataTransfer;
  cut(): DataTransfer;
  dispose(): void;
  failNextSend(): void;
  fill(ops: readonly DeltaOp[]): void;
  mrkdwn(): string;
  paste(data: DataTransfer): void;
  press(key: string, modifiers?: Modifiers): KeyboardEvent;
  select(index: number, length?: number): void;
  selectAll(): void;
  send(): Promise<SentMessage>;
  type(text: string): void;
}

const outbox: Outbox = { failNext: false, sent: [] };

export const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

let hostEnv = createFakeEnv();

export async function bootComposerHost() {
  hostEnv = createFakeEnv();
  const host = createHost({ env: hostEnv, reactive: solidReactive });
  setHost(host);
  await host.register(...composerServices(outbox));
}

export async function mountComposer(
  props: Partial<ComposerProps> = {},
  View = Composer,
): Promise<ComposerFixture> {
  outbox.sent.length = 0;
  const server = await fakeDraftServer([], hostEnv);
  const host = document.createElement("div");
  document.body.append(host);
  const dispose = render(() => <View channelId={parseChannelId("C1")} {...props} />, host);
  await settle();
  const editor = editorIn(host);
  editor.focus();

  const dispatchClipboard = (type: "copy" | "cut" | "paste", data = new DataTransfer()) => {
    editor.root.dispatchEvent(
      new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData: data }),
    );
    return data;
  };

  const press = (key: string, modifiers?: Modifiers) => pressKey(editor, key, modifiers);

  return {
    blocks: () => buildRichTextBlocks(editor.getOps()),
    copy: () => dispatchClipboard("copy"),
    cut: () => dispatchClipboard("cut"),
    dispose() {
      dispose();
      server.restore();
      host.remove();
    },
    failNextSend() {
      outbox.failNext = true;
    },
    fill(ops) {
      editor.focus();
      editor.setOps(ops.length ? ops : [{ insert: "\n" }]);
      editor.clearHistory();
      editor.setSelection(editor.getLength() - 1, 0, "silent");
    },
    mrkdwn: () => mrkdwnText(editor.getOps()),
    paste: (data) => {
      dispatchClipboard("paste", data);
    },
    editor,
    press,
    select: (index, length = 0) => editor.setSelection(index, length, "user"),
    selectAll: () => editor.setSelection(0, editor.getLength() - 1, "user"),
    async send() {
      const before = outbox.sent.length;
      press("Enter");
      await settle();
      const message = outbox.sent[before];
      if (!message) throw new Error("nothing was sent");
      return message;
    },
    sent: outbox.sent,
    server,
    type: (text) => typeText(editor, text),
  };
}
