import type { DataVisualizationBlock } from "@slock/types";
import { Match, Show, Switch } from "solid-js";
import Unsupported from "../Unsupported";
import { CartesianChart } from "./CartesianChart";
import { ChartLegend, seriesColorVar } from "./ChartLegend";
import { formatFull } from "./chartScale";
import "./DataVisualization.css";

const PERCENT_FORMAT = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
  style: "percent",
});

function PieChart(props: { segments: { label: string; value: number }[] }) {
  const total = () => props.segments.reduce((sum, s) => sum + s.value, 0) || 1;
  const gradient = () => {
    let acc = 0;
    return props.segments
      .map((s, i) => {
        const start = (acc / total()) * 360;
        acc += s.value;
        return `${seriesColorVar(i)} ${start}deg ${(acc / total()) * 360}deg`;
      })
      .join(", ");
  };
  return (
    <div class="bk-chart-pie-wrap flex-align-center">
      <div class="bk-chart-pie" style={{ background: `conic-gradient(${gradient()})` }} />
      <ChartLegend
        items={props.segments.map((s) => ({
          label: s.label,
          value: `${formatFull(s.value)} · ${PERCENT_FORMAT.format(s.value / total())}`,
        }))}
      />
    </div>
  );
}

export function DataVisualization(props: { block: DataVisualizationBlock }) {
  return (
    <section class="bk-chart">
      <div class="bk-chart-title">{props.block.title}</div>
      <Switch fallback={<Unsupported kind="chart" type={props.block.chart.type} />}>
        <Match keyed when={props.block.chart.type === "pie" ? props.block.chart : undefined}>
          {(c) => <PieChart segments={c.segments} />}
        </Match>
        <Match
          keyed
          when={
            props.block.chart.type === "bar" ||
            props.block.chart.type === "line" ||
            props.block.chart.type === "area"
              ? props.block.chart
              : undefined
          }
        >
          {(c) => (
            <>
              <CartesianChart axisConfig={c.axis_config} kind={c.type} series={c.series} />
              <Show when={c.series.length > 1}>
                <ChartLegend items={c.series.map((s) => ({ label: s.name }))} />
              </Show>
            </>
          )}
        </Match>
      </Switch>
    </section>
  );
}
