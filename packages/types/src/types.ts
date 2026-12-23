import type { Block } from "./blocks/blocks";
import type { Attachment, PendingFile, SlackFile } from "./fileTypes";
import type { ChannelId, FileId, TeamId, Ts, UserId } from "./ids";
import type { User } from "./userTypes";
import type { RawMessage } from "./wire/rawTypes";

export interface CanvasListItem {
  fileId: FileId;
  title: string;
}

export interface Reaction {
  count: number;
  name: string;
  users: UserId[];
}

export interface Huddle {
  creatorId?: UserId;
  ended: boolean;
  endedAt?: number;
  id: string;
  participantIds: UserId[];
  pastParticipantIds: UserId[];
  ringingIds: UserId[];
  startedAt?: number;
  threadTs?: Ts;
  topic: string;
}

export type MessageKind = "normal" | "system";

export interface Message {
  appId?: string;
  attachments?: Attachment[];
  blocks?: Block[];
  botIcon?: string;

  botId?: string;
  botName?: string;
  botTeamId?: TeamId;
  canvasComment?: { resolved: boolean; threadId: string };
  day: string;
  deleted?: boolean;
  deletedReplies?: Message[];
  edited?: boolean;
  editedTs?: Ts;
  editHistory?: string[];
  files?: SlackFile[];
  grouped?: Message[];
  huddle?: Huddle;
  id: string;
  pending?: boolean;
  pendingFiles?: PendingFile[];
  isBroadcast?: boolean;

  isEphemeral?: boolean;
  isSaved?: boolean;

  isLocked?: boolean;
  isSubscribed?: boolean;
  kind: MessageKind;
  latestReply?: Ts;
  metadata?: RawMessage["metadata"];
  reactions?: Reaction[];
  replyCount?: number;
  replyUsers?: UserId[];
  replyUsersCount?: number;
  subtype?: string;
  text: string;

  threadLastRead?: Ts;
  threadRoot?: Message;

  threadTs?: Ts;
  ts: Ts;
  userId: UserId | undefined;
}

export interface PostingRule {
  type?: string;
  userIds: UserId[];
}

export interface ChannelPosting {
  post?: PostingRule;
  readOnly?: boolean;
  thread?: PostingRule;
  threadOnly?: boolean;
}

export interface Channel {
  archived: boolean;
  canvasFileId?: FileId;
  id: ChannelId;
  lastActivity?: number;
  memberCount?: number;
  mentions?: number;
  name: string;
  posting?: ChannelPosting;
  private: boolean;
  topic: string;
  unread: boolean;
}

export interface DirectMessage {
  id: ChannelId;
  lastActivity?: number;
  mentions?: number;
  name?: string;
  topic?: string;
  unread: boolean;

  userId?: UserId;
  memberIds?: UserId[];
}

export interface ChannelDetails {
  archived: boolean;
  created: number;
  creatorId?: UserId;
  email?: string;
  id: ChannelId;
  memberCount?: number;
  name: string;
  private: boolean;
  purpose: string;
  topic: string;
}

export interface ChannelMembersPage {
  members: User[];
  nextCursor?: string;
}

export interface MemberPermissionsPatch {
  invite?: boolean;
  setPurpose?: boolean;
  setTopic?: boolean;
}

export interface BrowsableChannel {
  id: ChannelId;
  memberCount?: number;
  name: string;
  private: boolean;
  topic: string;
}

export type SectionSort = "default" | "recent";

export interface ChannelSection {
  channelIds: ChannelId[];
  id: string;
  name: string;

  sidebar: "hid" | "active" | "all";

  sort?: SectionSort;

  type: string;
}

export interface MessageShortcut {
  actionId: string;
  appId: string;
  appName: string;
  description?: string;
  icon?: string;
  name: string;
}
