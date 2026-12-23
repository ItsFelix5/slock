export type Ending = "dropped" | "elsewhere" | "ended" | "full" | "left" | "refused" | "removed";

export const ENDING_MESSAGES: Record<Ending, string> = {
  dropped: "The huddle connection dropped",
  elsewhere: "You joined from another device",
  ended: "The huddle ended",
  full: "This huddle is full",
  left: "",
  refused: "Slack refused the call, try again",
  removed: "You were removed from the huddle",
};

const MEETING_ENDED_CLOSE = 4410;
const AUDIO_ENDINGS: Record<number, Ending> = {
  301: "elsewhere",
  403: "refused",
  409: "full",
  410: "ended",
  411: "removed",
};

export const endingForClose = (code: number): Ending | undefined =>
  code === MEETING_ENDED_CLOSE ? "ended" : undefined;

export const endingForStatus = (status: number): Ending | undefined => AUDIO_ENDINGS[status];

export const isHealthyStatus = (status: number) => status >= 200 && status < 300;
