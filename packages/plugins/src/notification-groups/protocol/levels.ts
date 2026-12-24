export const LEVELS = ["hide", "silence", "notify", "breakthrough"] as const;

export type Level = (typeof LEVELS)[number];
export type Surface = "alert" | "show";

const FLOOR: Record<Surface, Level> = { alert: "notify", show: "silence" };

const rank = (level: Level) => LEVELS.indexOf(level);

export const isLevel = (value: unknown): value is Level => LEVELS.some((level) => level === value);

export const loudest = (levels: Level[]): Level =>
  levels.reduce<Level>((top, level) => (rank(level) > rank(top) ? level : top), "hide");

export const allows = (level: Level, surface: Surface) => rank(level) >= rank(FLOOR[surface]);

export const quiet = (level: Level, on: boolean): Level =>
  on && level === "notify" ? "silence" : level;
