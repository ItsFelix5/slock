import type { Block, ChannelId, SlackFile, Ts } from "@slock/types";
import type { IconName, useHoverIntent } from "@slock/ui";
import type { ProseEditor } from "@slock/ui/editor/prose";
import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import type { MentionTarget } from "./api/editor/mentionTarget";
import type { ComposerProps } from "./composerTypes";
import type { createPendingFilesStore } from "./lib/pendingFiles";

export type { ComposerProps } from "./composerTypes";

export type ComposerEditor = {
  props?: ComposerProps;
  editor(): ProseEditor | undefined;
  showPopover(render: (close: () => void) => JSX.Element): void;
};

export type ComposerTrailingProps = ComposerProps & { text: string };

export type ComposerAttachProps = ComposerEditor & {
  addFiles(files: File[]): void;
  close(): void;
  pickFiles(): void;
};

export type BindEditor = (editor: ProseEditor, host: ComposerEditor) => (() => void) | undefined;

export { type DateValue, dateValue } from "./lib/embedValues";
export { type LineBlock, registerLineBlock } from "./lib/lineBlocks";

export type ExtraSuggestion = {
  id: string;
  label: string;
  description?: string;
  insert: string;
  alternate?: Omit<ExtraSuggestion, "alternate">;
};

export type ComposerSuggest = {
  trigger: string;
  search(query: string): ExtraSuggestion[] | Promise<ExtraSuggestion[]>;
};

export type MentionCardProps = {
  anchor: () => HTMLElement | undefined;
  hoverIntent: ReturnType<typeof useHoverIntent>;
} & MentionTarget;

type OutgoingDraft = {
  channelId: ChannelId;
  threadTs?: Ts;
  text: string;
  blocks?: Block[];
  files: File[];
};

type BeforeSend = (
  draft: OutgoingDraft,
) => { cancel: string } | undefined | Promise<{ cancel: string } | undefined>;

export type SentMessage = {
  channelId: ChannelId;
  text: string;
  threadTs?: Ts;
  ts: Ts;
};

type AfterSend = (sent: SentMessage) => void | Promise<void>;

type DraftContent = {
  blocks: Block[];
  files: SlackFile[];
};

export type ComposerDraftAction = {
  icon: IconName;
  label: string;
  namePlaceholder: string;
  save(name: string, draft: DraftContent): void;
};

declare module "@slock/core/types" {
  interface Services {
    composer: {
      pendingFiles: ReturnType<typeof createPendingFilesStore>;
      cleanPastedLinks: () => boolean;
    };
  }
  interface Points {
    "composer.afterSend": AfterSend;
    "composer.attach": Component<ComposerAttachProps>;
    "composer.beforeSend": BeforeSend;
    "composer.draftAction": ComposerDraftAction;
    "composer.editor": BindEditor;
    "composer.input": Component<ComposerProps>;
    "composer.notice": Component<ComposerProps>;
    "composer.mentionCard": Component<MentionCardProps>;
    "composer.suggest": ComposerSuggest;
    "composer.trailing": Component<ComposerTrailingProps>;
  }
}
