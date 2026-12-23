import { repliesPath, replyWindow } from "@slock/slack";
import { parseThreadSegment } from "../protocol/paneUrl";

export function threadPreloads(pathname: string): string[] {
  return pathname.split("/").flatMap((segment) => {
    const thread = parseThreadSegment(segment);
    return thread ? [repliesPath(thread.channelId, thread.ts, replyWindow(thread.ts))] : [];
  });
}
