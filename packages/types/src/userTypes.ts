import type { ChannelId, UserId } from "./ids";

export interface UserCustomField {
  alt?: string;
  id: string;
  value: string;
}

export interface UserProfile {
  customFields?: UserCustomField[];
  email?: string;
  startDate?: string;
}

export interface User {
  appId?: string;
  avatarColor: string;
  avatarUrl?: string;
  botId?: string;
  customFields?: UserCustomField[];
  deactivated?: boolean;
  email?: string;
  id: UserId;
  isBot?: boolean;
  isExternal?: boolean;

  isWorkspaceAdmin?: boolean;
  isWorkspaceOwner?: boolean;

  name: string;
  originalName?: string;
  phone?: string;

  presence?: "active" | "away";
  pronouns?: string;
  realName?: string;
  startDate?: string;
  statusEmoji?: string;
  statusText?: string;
  teamId?: string;
  title?: string;
  tz?: string;
  tzLabel?: string;
  username?: string;
}

export interface Usergroup {
  id: string;

  name: string;
}

export interface UsergroupDetails {
  channelIds: ChannelId[];
  createdBy?: UserId;
  dateCreate?: number;
  description: string;
  handle: string;
  id: string;
  isSection: boolean;
  memberCount: number;
  memberIds: UserId[];
  title: string;
}

export interface ProfileFieldDef {
  fieldName?: string;
  id: string;
  label: string;
  readOnly?: boolean;
  type?: string;
}
