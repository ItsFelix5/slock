import { richTextBlocksToPlainText } from "@slock/slack";
import { getCachedWorkspaceDomain } from "@slock/slack/client";
import type { TableBlock } from "@slock/types";
import { Icon, IconButton } from "@slock/ui";
import { createMemo, createSignal, For, Show } from "solid-js";
import type { BlockActionContext } from "../BlockKit";
import "./DataTable.css";
import { nextDirection, pageSizeOf, type SortDirection, sortRows } from "./dataTableRows";
import { Cell, columnStyle, type TableCell } from "./Table";

function textOf(cell: TableCell): string {
  if (cell.type === "rich_text")
    return richTextBlocksToPlainText(
      [{ elements: cell.elements ?? [], type: "rich_text" }],
      getCachedWorkspaceDomain(),
    );
  return cell.text ?? String(cell.value ?? "");
}

export function DataTable(props: { block: TableBlock; context?: BlockActionContext }) {
  const [sort, setSort] = createSignal<{ column: number; direction: SortDirection }>();
  const [page, setPage] = createSignal(0);
  const header = () => props.block.rows[0] ?? [];
  const pageSize = () => pageSizeOf(props.block);
  const sorted = createMemo(() => {
    const body = props.block.rows.slice(1);
    const active = sort();
    return active ? sortRows(body, active.column, active.direction, textOf) : body;
  });
  const pageCount = () => Math.max(1, Math.ceil(sorted().length / pageSize()));
  const current = () => Math.min(page(), pageCount() - 1);
  const visible = () => sorted().slice(current() * pageSize(), (current() + 1) * pageSize());
  const padding = () => Array.from({ length: pageSize() - visible().length });
  const headerColumn = () => props.block.row_header_column_index ?? 0;
  const first = () => (sorted().length === 0 ? 0 : current() * pageSize() + 1);
  const last = () => Math.min(sorted().length, (current() + 1) * pageSize());

  const cycle = (column: number) => {
    const current = sort();
    const direction = nextDirection(current?.column === column ? current.direction : undefined);
    setSort(direction ? { column, direction } : undefined);
    setPage(0);
  };

  return (
    <div class="bk-data-table flex-col">
      <div class="bk-table-scroll">
        <table class="bk-table">
          <Show when={props.block.caption}>{(caption) => <caption>{caption()}</caption>}</Show>
          <thead>
            <tr>
              <For each={header()}>
                {(cell, index) => (
                  <th scope="col" style={columnStyle(props.block, index())}>
                    <button
                      class="btn-reset bk-sort flex-align-center"
                      onClick={() => cycle(index())}
                      type="button"
                    >
                      {textOf(cell)}
                      <span class="bk-sort-icon">
                        <Show when={sort()?.column === index()}>
                          <Icon
                            name={sort()?.direction === "asc" ? "arrow-up" : "arrow-down"}
                            size={12}
                          />
                        </Show>
                      </span>
                    </button>
                  </th>
                )}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={visible()}>
              {(row) => (
                <tr>
                  <For each={row}>
                    {(cell, index) => {
                      const content = () => (
                        <Cell blockId={props.block.block_id} cell={cell} context={props.context} />
                      );
                      return (
                        <Show
                          fallback={<td style={columnStyle(props.block, index())}>{content()}</td>}
                          when={index() === headerColumn()}
                        >
                          <th scope="row" style={columnStyle(props.block, index())}>
                            {content()}
                          </th>
                        </Show>
                      );
                    }}
                  </For>
                </tr>
              )}
            </For>
            <For each={padding()}>
              {() => (
                <tr class="bk-data-table-pad">
                  <For each={header()}>{() => <td>&nbsp;</td>}</For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
      <div class="bk-data-table-footer flex-align-center">
        <span class="bk-data-table-range">
          {first()}-{last()} of {sorted().length}
        </span>
        <IconButton
          disabled={current() === 0}
          icon="arrow-left"
          onClick={() => setPage(current() - 1)}
          size="sm"
        />
        <IconButton
          disabled={current() >= pageCount() - 1}
          icon="arrow-right"
          onClick={() => setPage(current() + 1)}
          size="sm"
        />
      </div>
    </div>
  );
}
