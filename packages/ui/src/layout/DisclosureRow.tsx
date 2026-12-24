import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import Icon from "../media/Icon";
import "./DisclosureRow.css";

interface DisclosureRowProps {
  children: JSX.Element;
  onToggle: () => void;
  open: boolean;
  summary: string;
  title: string;
  trailing?: JSX.Element;
}

export default function DisclosureRow(props: DisclosureRowProps) {
  return (
    <div class="disclosure-row">
      <div class="disclosure-head flex-align-center">
        <button
          class="disclosure-toggle btn-reset flex-align-center"
          onClick={props.onToggle}
          type="button"
        >
          <Icon name={props.open ? "caret-down" : "caret-right"} size={16} />
          <span class="disclosure-text flex-col">
            <span class="disclosure-title truncate">{props.title}</span>
            <span class="disclosure-summary truncate">{props.summary}</span>
          </span>
        </button>
        {props.trailing}
      </div>
      <Show when={props.open}>
        <div class="disclosure-body flex-col">{props.children}</div>
      </Show>
    </div>
  );
}
