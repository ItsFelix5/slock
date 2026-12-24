import { LEVELS, type Level } from "../protocol/levels";

export const LEVEL_LABELS: Record<Level, string> = {
  breakthrough: "Always notify",
  hide: "Hide",
  notify: "Notify",
  silence: "Silence",
};

export const LEVEL_OPTIONS = [...LEVELS].reverse();

export const LEVEL_SELECT_OPTIONS = LEVEL_OPTIONS.map((value) => ({
  label: LEVEL_LABELS[value],
  value,
}));
