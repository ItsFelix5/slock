import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost } from "@slock/core/services";
import type { TableBlock } from "@slock/types";
import { flush } from "solid-js";
import { DataTable } from "../../../packages/blockkit/src/blocks/DataTable";
import { createFakeEnv } from "../../support/core";
import { mount, unmountAll } from "../../support/dom";

beforeAll(() => {
  setHost(createHost({ env: createFakeEnv() }));
});

afterEach(unmountAll);

const text = (value: string) => ({ text: value, type: "raw_text" as const });
const num = (value: number) => ({ type: "raw_number" as const, value });

const block = (overrides: Partial<TableBlock> = {}): TableBlock => ({
  rows: [
    [text("Name"), text("Score")],
    [text("c"), num(10)],
    [text("a"), num(9)],
    [text("b"), num(100)],
    [text("d"), num(1)],
    [text("e"), num(2)],
    [text("f"), num(3)],
    [text("g"), num(4)],
  ],
  type: "data_table",
  ...overrides,
});

const names = (root: HTMLElement) =>
  [...root.querySelectorAll("tbody tr:not(.bk-data-table-pad)")].map(
    (row) => row.firstElementChild?.textContent,
  );

const click = (element: Element | null | undefined) => {
  element?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  flush();
};

describe("data table", () => {
  test("shows 5 rows by default and pads short pages", () => {
    const root = mount(() => <DataTable block={block()} />);
    expect(names(root)).toEqual(["c", "a", "b", "d", "e"]);
    expect(root.querySelector(".bk-data-table-range")?.textContent).toBe("1-5 of 7");
    click(root.querySelectorAll(".bk-data-table-footer button")[1]);
    expect(names(root)).toEqual(["f", "g"]);
    expect(root.querySelectorAll(".bk-data-table-pad").length).toBe(3);
    expect(root.querySelector(".bk-data-table-range")?.textContent).toBe("6-7 of 7");
  });

  test("honors page_size and clamps it to 1-100", () => {
    const small = mount(() => <DataTable block={block({ page_size: 2 })} />);
    expect(names(small)).toEqual(["c", "a"]);
    const clamped = mount(() => <DataTable block={block({ page_size: 0 })} />);
    expect(names(clamped)).toEqual(["c"]);
  });

  test("sorts numeric columns by value and cycles asc, desc, off", () => {
    const root = mount(() => <DataTable block={block({ page_size: 3 })} />);
    const [, score] = root.querySelectorAll("thead button");
    click(score);
    expect(names(root)).toEqual(["d", "e", "f"]);
    click(score);
    expect(names(root)).toEqual(["b", "c", "a"]);
    click(score);
    expect(names(root)).toEqual(["c", "a", "b"]);
  });

  test("sorts text columns and resets to the first page", () => {
    const root = mount(() => <DataTable block={block({ page_size: 2 })} />);
    click(root.querySelectorAll(".bk-data-table-footer button")[1]);
    click(root.querySelector("thead button"));
    expect(names(root)).toEqual(["a", "b"]);
  });

  test("renders the row header column as a row th", () => {
    const root = mount(() => <DataTable block={block({ row_header_column_index: 1 })} />);
    expect(root.querySelector("tbody th[scope=row]")?.textContent).toBe("10");
  });

  test("uses the fallback only when the action element is missing", () => {
    const root = mount(() => (
      <DataTable
        block={{
          rows: [
            [text("Task")],
            [{ fallback: text("n/a"), type: "action_cell" }],
            [
              {
                element: {
                  action_id: "go",
                  text: { text: "Go", type: "plain_text" },
                  type: "button",
                },
                fallback: text("n/a"),
                type: "action_cell",
              },
            ],
          ],
          type: "data_table",
        }}
      />
    ));
    const rows = [...root.querySelectorAll("tbody tr")];
    expect(rows[0]?.textContent).toBe("n/a");
    expect(rows[1]?.querySelector("button")?.textContent).toContain("Go");
  });
});
