import { FIRST_HISTORY_PAGE_SIZE, isChannelId } from "@slock/slack";

export function channelPreloads(pathname: string): string[] {
  return pathname
    .split("/")
    .filter(isChannelId)
    .flatMap((id) => [
      `/api/channels/${id}/view`,
      `/api/channels/${id}/messages?limit=${FIRST_HISTORY_PAGE_SIZE}`,
    ]);
}
