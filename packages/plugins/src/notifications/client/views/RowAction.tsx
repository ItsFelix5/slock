import type { JSX } from "@solidjs/web";

export default function RowAction(props: {
  children: JSX.Element;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  return (
    <button
      class="settings-list-row-action btn-reset text-muted"
      disabled={props.disabled}
      onClick={props.onClick}
      type={props.type ?? "button"}
    >
      {props.children}
    </button>
  );
}
