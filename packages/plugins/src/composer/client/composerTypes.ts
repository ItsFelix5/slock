import type { Attachment, Block, ChannelId, FileId, Message, SlackFile, Ts } from "@slock/types";

interface ComposerEditingProps {
  initialAttachments?: Attachment[];
  initialBlocks?: Block[];
  initialFiles?: SlackFile[];
  initialText?: string;
  newFilesError?: string;
  onCancel: () => void;
  onSave: (
    text: string,
    blocks?: Block[],
    fileIds?: FileId[],
    removedAttachmentIds?: number[],
  ) => Promise<boolean>;
}

export interface ComposerReplyToProps {
  message?: Message;
  onCancel: () => void;
  onJump: () => void;
  onRestore: () => void;
  onSent: () => void;
  permalink: string;
}

export interface ComposerProps {
  channelId: ChannelId;
  editing?: ComposerEditingProps;
  paneId?: string;
  placeholder?: string;
  replyTo?: ComposerReplyToProps;
  threadTs?: Ts;
}
