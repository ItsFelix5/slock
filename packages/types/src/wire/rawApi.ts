import type { Block } from "../blocks/blocks";
import type { RawFile } from "./rawTypes";

export interface RawDraftEntry {
  blocks: Block[];
  channelId: string;
  clientMsgId: string;
  files: RawFile[];
  id: string;
  lastUpdatedTs?: string;
  threadTs?: string;
  unfurl: string[];
}
