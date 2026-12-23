import type { ChartAxisConfig, ChartSeries } from "@slock/types";
import { createMemo, createSignal, For, Show } from "solid-js";
import { seriesColorVar } from "./ChartLegend";
import { formatCompact, formatFull, labelStep, niceScale, percentUp } from "./chartScale";

type Kind = "bar" | "line" | "area";

const BAR_GROUP_SHARE = 0.7;

function valueAt(series: ChartSeries, category: string, index: number) {
  return (series.data.find((p) => p.label === category) ?? series.data[index])?.value ?? 0;
}

export function CartesianChart(props: {
  axisConfig: ChartAxisConfig;
  kind: Kind;
  series: ChartSeries[];
}) {
  const categories = () => props.axisConfig.categories;
  const count = () => Math.max(1, categories().length);
  const rows = createMemo(() =>
    props.series.map((s) => categories().map((c, i) => valueAt(s, c, i))),
  );
  const scale = createMemo(() => niceScale(rows().flat()));
  const toY = (value: number) => 100 - percentUp(value, scale());
  const cell = () => 100 / count();
  const centerX = (index: number) => (index + 0.5) * cell();
  const step = () => labelStep(count());
  const [active, setActive] = createSignal<{ index: number }>();

  const hover = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * count());
    setActive({ index: Math.min(count() - 1, Math.max(0, index)) });
  };

  const move = (event: KeyboardEvent) => {
    const current = active()?.index;
    const keys: Record<string, number> = {
      ArrowLeft: Math.max(0, (current ?? count()) - 1),
      ArrowRight: Math.min(count() - 1, (current ?? -1) + 1),
      End: count() - 1,
      Home: 0,
    };
    if (event.key === "Escape") {
      setActive(undefined);
      return;
    }
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive({ index: next });
  };

  const barX = (category: number, series: number) => {
    const group = cell() * BAR_GROUP_SHARE;
    const width = group / props.series.length;
    return category * cell() + (cell() - group) / 2 + series * width;
  };

  return (
    <div class="bk-chart-cartesian">
      <Show when={props.axisConfig.y_label}>
        <div class="bk-chart-axis-title">{props.axisConfig.y_label}</div>
      </Show>
      <div class="bk-chart-frame">
        <div class="bk-chart-y">
          <For each={scale().ticks}>
            {(tick) => (
              <span style={{ bottom: `${percentUp(tick, scale())}%` }}>{formatCompact(tick)}</span>
            )}
          </For>
        </div>
        <div
          class="bk-chart-plot"
          onBlur={() => setActive(undefined)}
          onKeyDown={move}
          onPointerLeave={() => setActive(undefined)}
          onPointerMove={hover}
          tabindex={0}
        >
          <svg class="bk-chart-svg" preserveAspectRatio="none" viewBox="0 0 100 100">
            <For each={scale().ticks}>
              {(tick) => (
                <line
                  class={tick === 0 ? "bk-chart-zero" : "bk-chart-grid"}
                  x1={0}
                  x2={100}
                  y1={toY(tick)}
                  y2={toY(tick)}
                />
              )}
            </For>
            <Show when={props.kind === "bar"}>
              <For each={rows()}>
                {(row, si) => (
                  <For each={row}>
                    {(value, ci) => (
                      <rect
                        fill={seriesColorVar(si())}
                        height={Math.abs(toY(value) - toY(0))}
                        width={(cell() * BAR_GROUP_SHARE) / props.series.length}
                        x={barX(ci(), si())}
                        y={Math.min(toY(value), toY(0))}
                      />
                    )}
                  </For>
                )}
              </For>
            </Show>
            <Show when={props.kind !== "bar"}>
              <For each={rows()}>
                {(row, si) => {
                  const line = () =>
                    row.map((v, i) => `${i === 0 ? "M" : "L"}${centerX(i)},${toY(v)}`).join(" ");
                  return (
                    <>
                      <Show when={props.kind === "area"}>
                        <path
                          class="bk-chart-area"
                          d={`${line()} L${centerX(row.length - 1)},${toY(0)} L${centerX(0)},${toY(0)} Z`}
                          fill={seriesColorVar(si())}
                        />
                      </Show>
                      <path class="bk-chart-line" d={line()} stroke={seriesColorVar(si())} />
                      <For each={row}>
                        {(value, ci) => (
                          <path
                            class="bk-chart-dot"
                            d={`M${centerX(ci())},${toY(value)} h0`}
                            stroke={seriesColorVar(si())}
                          />
                        )}
                      </For>
                    </>
                  );
                }}
              </For>
            </Show>
          </svg>
          <Show keyed when={active()}>
            {({ index }) => (
              <>
                <div
                  class="bk-chart-band"
                  style={{ left: `${index * cell()}%`, width: `${cell()}%` }}
                />
                <div
                  class="bk-chart-readout surface-popover"
                  style={
                    index < count() / 2
                      ? { left: `${(index + 1) * cell()}%` }
                      : { right: `${100 - index * cell()}%` }
                  }
                >
                  <div class="bk-chart-readout-title">{categories()[index]}</div>
                  <For each={props.series}>
                    {(s, si) => (
                      <div class="bk-chart-readout-row flex-align-center">
                        <i style={{ background: seriesColorVar(si()) }} />
                        <span class="grow truncate">{s.name}</span>
                        <span class="bk-chart-readout-value">
                          {formatFull(rows()[si()]?.[index] ?? 0)}
                        </span>
                      </div>
                    )}
                  </For>
                </div>
              </>
            )}
          </Show>
        </div>
        <div class="bk-chart-x">
          <For each={categories()}>
            {(category, i) => (
              <Show when={i() % step() === 0}>
                <span style={{ left: `${centerX(i())}%`, "max-width": `${cell() * step()}%` }}>
                  {category}
                </span>
              </Show>
            )}
          </For>
        </div>
      </div>
      <Show when={props.axisConfig.x_label}>
        <div class="bk-chart-axis-title bk-chart-axis-title--x">{props.axisConfig.x_label}</div>
      </Show>
    </div>
  );
}
