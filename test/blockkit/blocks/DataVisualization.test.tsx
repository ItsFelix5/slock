import { afterEach, describe, expect, test } from "bun:test";
import type { Block, DataVisualizationBlock } from "@slock/types";
import { flush } from "solid-js";
import BlockKit from "../../../packages/blockkit/src/BlockKit";
import { mount, unmountAll } from "../../support/dom";

afterEach(unmountAll);

const bar: DataVisualizationBlock = {
  chart: {
    axis_config: { categories: ["Mon", "Tue", "Wed"], x_label: "Day", y_label: "Orders" },
    series: [
      {
        data: [
          { label: "Mon", value: 10 },
          { label: "Tue", value: 30 },
          { label: "Wed", value: -5 },
        ],
        name: "Web",
      },
      {
        data: [
          { label: "Wed", value: 4 },
          { label: "Mon", value: 8 },
          { label: "Tue", value: 6 },
        ],
        name: "Store",
      },
    ],
    type: "bar",
  },
  title: "Orders",
  type: "data_visualization",
};

const withChart = (chart: DataVisualizationBlock["chart"]): DataVisualizationBlock => ({
  ...bar,
  chart,
});

describe("data visualization", () => {
  test("bar draws one rect per series and category, with titles and axis captions", () => {
    const root = mount(() => <BlockKit blocks={[bar]} />);
    expect(root.querySelector(".bk-chart-title")?.textContent).toBe("Orders");
    expect(root.querySelectorAll(".bk-chart-svg rect").length).toBe(6);
    expect(root.querySelectorAll(".bk-chart-axis-title").length).toBe(2);
    expect([...root.querySelectorAll(".bk-chart-x span")].map((s) => s.textContent)).toEqual([
      "Mon",
      "Tue",
      "Wed",
    ]);
  });

  test("series data is matched to categories by label, not position", () => {
    const root = mount(() => <BlockKit blocks={[bar]} />);
    const plot = root.querySelector<HTMLElement>(".bk-chart-plot");
    plot?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Home" }));
    flush();
    const rows = [...root.querySelectorAll(".bk-chart-readout-row")];
    expect(rows.map((r) => r.querySelector(".bk-chart-readout-value")?.textContent)).toEqual([
      "10",
      "8",
    ]);
  });

  test("arrow keys move the readout across categories and Escape clears it", () => {
    const root = mount(() => <BlockKit blocks={[bar]} />);
    const plot = root.querySelector<HTMLElement>(".bk-chart-plot");
    const press = (key: string) => {
      plot?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key }));
      flush();
    };
    expect(root.querySelector(".bk-chart-readout")).toBeNull();
    press("ArrowRight");
    expect(root.querySelector(".bk-chart-readout-title")?.textContent).toBe("Mon");
    press("ArrowRight");
    expect(root.querySelector(".bk-chart-readout-title")?.textContent).toBe("Tue");
    press("End");
    expect(root.querySelector(".bk-chart-readout-title")?.textContent).toBe("Wed");
    press("Escape");
    expect(root.querySelector(".bk-chart-readout")).toBeNull();
  });

  test("a single series has no legend, several do", () => {
    const one = withChart({
      axis_config: { categories: ["A"] },
      series: [{ data: [{ label: "A", value: 1 }], name: "Only" }],
      type: "line",
    });
    expect(mount(() => <BlockKit blocks={[one]} />).querySelector(".bk-chart-legend")).toBeNull();
    unmountAll();
    expect(
      mount(() => <BlockKit blocks={[bar]} />).querySelectorAll(".bk-chart-legend-item").length,
    ).toBe(2);
  });

  test("line and area draw a path and a dot per point, area adds a fill", () => {
    const chart = {
      axis_config: { categories: ["A", "B"] },
      series: [
        {
          data: [
            { label: "A", value: 1 },
            { label: "B", value: 2 },
          ],
          name: "S",
        },
      ],
    };
    const line = mount(() => <BlockKit blocks={[withChart({ ...chart, type: "line" })]} />);
    expect(line.querySelectorAll(".bk-chart-dot").length).toBe(2);
    expect(line.querySelector(".bk-chart-area")).toBeNull();
    unmountAll();
    const area = mount(() => <BlockKit blocks={[withChart({ ...chart, type: "area" })]} />);
    expect(area.querySelectorAll(".bk-chart-area").length).toBe(1);
  });

  test("pie lists value and share per segment", () => {
    const pie = withChart({
      segments: [
        { label: "Yes", value: 3 },
        { label: "No", value: 1 },
      ],
      type: "pie",
    });
    const root = mount(() => <BlockKit blocks={[pie]} />);
    const values = [...root.querySelectorAll(".bk-chart-legend-value")].map((v) => v.textContent);
    expect(values[0]).toContain("75");
    expect(values[1]).toContain("25");
  });

  test("an unknown chart type falls back to unsupported", () => {
    const odd: Block = {
      chart: { segments: [], type: "radar" },
      title: "Odd",
      type: "data_visualization",
    };
    const root = mount(() => <BlockKit blocks={[odd]} />);
    expect(root.querySelector(".bk-unsupported")?.textContent).toContain("radar");
  });
});
