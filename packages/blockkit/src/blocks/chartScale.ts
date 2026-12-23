const TARGET_TICKS = 4;
const MAX_X_LABELS = 8;
const NICE_STEPS = [1, 2, 2.5, 5, 10];

export interface ChartScale {
  max: number;
  min: number;
  ticks: number[];
}

export function niceScale(values: number[]): ChartScale {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const rough = (high - low || 1) / TARGET_TICKS;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = magnitude * (NICE_STEPS.find((s) => s * magnitude >= rough) ?? 10);
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(high / step) * step || step;
  const ticks = Array.from(
    { length: Math.round((max - min) / step) + 1 },
    (_, i) => min + i * step,
  );
  return { max, min, ticks };
}

export function percentUp(value: number, scale: ChartScale): number {
  return ((value - scale.min) / (scale.max - scale.min)) * 100;
}

const compact = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, notation: "compact" });
const full = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export const formatCompact = (value: number) => compact.format(value);
export const formatFull = (value: number) => full.format(value);

export function labelStep(count: number): number {
  return Math.ceil(count / MAX_X_LABELS);
}
