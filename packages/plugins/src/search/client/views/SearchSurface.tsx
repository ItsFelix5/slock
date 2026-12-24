import { inside, scrollActiveListOption, useShortcut } from "@slock/ui";
import { Show, untrack } from "solid-js";
import type { SearchRow } from "../engine/rows";
import { createSearchSession } from "../engine/session";
import { FILE_FILTERS, isFileScope, MESSAGE_FILTERS, type SearchInputs } from "../searchQuery";
import FilterMenu from "./FilterMenu";
import { openRow, type RowAction, rowAction } from "./openRow";
import ScopeBar from "./ScopeBar";
import SearchList from "./SearchList";
import SearchQueryInput, { type SearchQueryInputHandle } from "./SearchQueryInput";
import "./Search.css";

export default function SearchSurface(props: {
  handle?: (handle: SearchQueryInputHandle) => void;
  initial: SearchInputs;
  jumpOnly?: boolean;
  onChange?: (inputs: SearchInputs) => void;
  onEscape?: () => void;
  onOpened?: () => void;
  searchMessages?: (query: string) => void;
}) {
  let input: SearchQueryInputHandle | undefined;
  let list: HTMLDivElement | undefined;
  let root: HTMLDivElement | undefined;

  const initial = untrack(() => props.initial);
  const jumpOnly = untrack(() => !!props.jumpOnly);
  const messages = initial.scope === "messages";
  const filters = jumpOnly ? [] : FILE_FILTERS;
  const session = createSearchSession({
    initial,
    jumpOnly,
    onChange: (inputs) => props.onChange?.(inputs),
    open: async (row, split) => {
      if (await openRow(row, split)) props.onOpened?.();
    },
    searchMessages: (query) => props.searchMessages?.(query),
    writeInput: (query) => input?.setQuery(query),
  });

  const actionFor = (row: SearchRow): RowAction | undefined => {
    const action = jumpOnly ? undefined : rowAction(row);
    if (!action) return;
    return {
      icon: action.icon,
      run: () => {
        props.onOpened?.();
        action.run();
      },
    };
  };
  const activeAction = () => {
    const row = session.rows()[session.activeIndex() ?? -1];
    return row && actionFor(row);
  };

  const target = inside(() => root);
  const openResultMenu = () => {
    const row = list?.querySelector<HTMLElement>(".active .result-message-card-main");
    if (!row) return;
    const { left, top } = row.getBoundingClientRect();
    row.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, clientX: left, clientY: top }),
    );
  };
  useShortcut({
    combo: { key: "F10", shift: true },
    group: "Lists",
    handler: openResultMenu,
    id: "search.resultMenu",
    label: "Search result menu",
    scope: "lists",
    target,
  });
  useShortcut({
    combo: { key: "ContextMenu" },
    group: "Lists",
    handler: openResultMenu,
    id: "search.resultMenuKey",
    label: "Search result menu",
    scope: "lists",
    target,
  });
  useShortcut({
    allowInInputs: true,
    allowRepeat: false,
    combo: { key: "Enter", mod: true },
    enabled: () => !session.busy() && !!activeAction(),
    group: "Lists",
    handler: () => activeAction()?.run(),
    id: "search.rowAction",
    label: "Open profile or search conversation",
    scope: "lists",
    target,
  });
  useShortcut({
    allowInInputs: true,
    combo: { key: "g", mod: true },
    enabled: () => !!props.searchMessages && !jumpOnly,
    group: "App",
    handler: () => props.searchMessages?.(session.typed().query),
    id: "search.expand",
    label: "Search messages for this",
    scope: "general",
    target,
  });

  return (
    <div class="search-surface flex-col" ref={root}>
      <div class="search-header flex-align-center">
        <SearchQueryInput
          handle={(handle) => {
            input = handle;
            props.handle?.(handle);
          }}
          initial={initial.query}
          list={{
            enabled: () => session.rows().length > 0,
            move: (direction) => {
              session.move(direction);
              scrollActiveListOption(() => list);
            },
          }}
          modifiers={messages ? MESSAGE_FILTERS : filters}
          onEscape={props.onEscape}
          onQuery={session.setQuery}
          onRemove={session.removeActiveHistory}
          onSubmit={session.submit}
          placeholder={messages ? "Search messages" : "Jump to channels, people, files"}
          suggestSigils={messages}
          suggestWords={messages || isFileScope(session.typed().scope)}
        />
        <Show when={messages}>
          <FilterMenu input={() => input} session={session} />
        </Show>
      </div>
      <Show when={!(messages || jumpOnly)}>
        <ScopeBar session={session} target={target} />
      </Show>
      <SearchList
        ref={(el) => {
          list = el;
        }}
        rowAction={actionFor}
        session={session}
        target={target}
      />
    </div>
  );
}
