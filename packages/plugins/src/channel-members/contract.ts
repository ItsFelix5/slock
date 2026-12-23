// Slack answers at most 500 ids per presence_query.
export const PEOPLE_LIMIT = 500;

export interface ChannelCounts {
  apps: number;
  people: number;
}
