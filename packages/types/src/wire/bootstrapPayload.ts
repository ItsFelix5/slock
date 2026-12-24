import type { RawChannel, RawCountGroup } from "./rawTypes";
import type { RawUser } from "./rawUsers";

interface RawBootIm {
  created?: number;
  id: string;
  is_open?: boolean;
  updated?: number;
  user?: string;
}

export interface BootstrapPayload {
  channel_sections?: string;
  channels?: RawChannel[];
  emoji_use?: string;
  error?: Record<string, string>;
  frecency?: string;
  ims?: RawBootIm[];
  is_open?: string[];
  mpims?: RawChannel[];
  notification_prefs?: string;
  notifications?: Record<string, number>;
  priority_dnd_override?: boolean;
  retry_after?: Record<string, string>;
  self?: RawUser;
  starred?: (string | { channel?: string; id?: string })[];
  subteams?: { all?: string[]; self?: string[] };
  time24?: boolean;
  vip_users?: string;
  unreads?: {
    channels?: RawCountGroup[];
    ims?: RawCountGroup[];
    mpims?: RawCountGroup[];
  };
}
