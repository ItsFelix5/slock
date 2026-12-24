import { IconButton } from "@slock/ui";
import { Show } from "solid-js";
import type { SearchRow } from "../../engine/rows";
import type { SearchSession } from "../../engine/session";
import type { RowAction } from "../openRow";
import MessageRow from "./MessageRow";
import RowContent from "./RowContent";

export default function ResultRow(props: {
  action: RowAction | undefined;
  index: number;
  row: SearchRow;
  session: SearchSession;
}) {
  const { row } = props;
  const active = () => props.session.activeIndex() === props.index;
  const activate = (split: boolean) => props.session.activate(props.index, split);
  const hover = () => props.session.select(props.index);
  if (row.kind === "message") {
    return (
      <MessageRow
        active={active()}
        message={row.message}
        onActivate={activate}
        onHover={hover}
        session={props.session}
      />
    );
  }
  const sideAction = (): RowAction | undefined => {
    if (row.kind !== "history") return props.action;
    return {
      icon: "close",
      run: () => {
        hover();
        props.session.removeActiveHistory();
      },
    };
  };
  return (
    <div class={["search-row-line flex-align-center", { active: active() }]} onMouseMove={hover}>
      <button
        class={[
          "search-row btn-reset flex-align-center",
          { "search-row-action": row.kind === "messages" },
        ]}
        onClick={(event) => activate(event.shiftKey)}
        tabindex={-1}
        type="button"
      >
        <RowContent row={row} session={props.session} />
      </button>
      <Show when={sideAction()}>
        {(action) => (
          <IconButton
            class="search-row-side"
            icon={action().icon}
            onClick={() => action().run()}
            size="md"
            tabindex={-1}
            tone="dim"
          />
        )}
      </Show>
    </div>
  );
}
