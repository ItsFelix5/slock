import type { TableBlock } from "@slock/types";
import type { JSX } from "@solidjs/web";
import { For, Show } from "solid-js";
import type { BlockActionContext } from "../BlockKit";
import ElementRenderer from "../elements/ElementRenderer";
import RichText from "./RichText";
import "./Table.css";

export type TableCell = TableBlock["rows"][number][number];

export function Cell(props: {
  blockId?: string;
  cell: TableCell;
  context?: BlockActionContext;
}): JSX.Element {
  const missing = props.cell.type === "action_cell" && !props.cell.element;
  const cell = missing && props.cell.fallback ? props.cell.fallback : props.cell;
  if (cell.type === "action_cell")
    return (
      <Show when={cell.element}>
        {(el) => <ElementRenderer blockId={props.blockId} context={props.context} el={el()} />}
      </Show>
    );
  return cell.type === "rich_text" ? (
    <RichText block={{ elements: cell.elements ?? [], type: "rich_text" }} />
  ) : (
    (cell.text ?? cell.value)
  );
}

export function columnStyle(block: TableBlock, index: number) {
  const setting = block.column_settings?.[index] ?? undefined;
  return {
    "text-align": setting?.align,
    "white-space": setting?.is_wrapped ? "normal" : "nowrap",
  };
}

export function Table(props: { block: TableBlock; context?: BlockActionContext }) {
  return (
    <div class="bk-table-scroll">
      <table class="bk-table">
        <Show when={props.block.caption}>{(caption) => <caption>{caption()}</caption>}</Show>
        <tbody>
          <For each={props.block.rows}>
            {(row, rowIndex) => (
              <tr>
                <For each={row}>
                  {(cell, index) => {
                    const style = () => columnStyle(props.block, index());
                    const content = () => (
                      <Cell blockId={props.block.block_id} cell={cell} context={props.context} />
                    );
                    return (
                      <Show fallback={<td style={style()}>{content()}</td>} when={rowIndex() === 0}>
                        <th scope="col" style={style()}>
                          {content()}
                        </th>
                      </Show>
                    );
                  }}
                </For>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
  );
}
