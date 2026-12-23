import { For } from "solid-js";

export function seriesColorVar(index: number) {
  return `var(--bk-chart-series-${(index % 12) + 1})`;
}

export function ChartLegend(props: { items: { label: string; value?: string }[] }) {
  return (
    <ul class="bk-chart-legend">
      <For each={props.items}>
        {(item, index) => (
          <li class="bk-chart-legend-item flex-align-center">
            <i style={{ background: seriesColorVar(index()) }} />
            <span class="grow truncate">{item.label}</span>
            <span class="bk-chart-legend-value">{item.value}</span>
          </li>
        )}
      </For>
    </ul>
  );
}
