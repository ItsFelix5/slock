import { Isolated, usePoint } from "@slock/core/solid";
import type { ChannelId } from "@slock/types";
import { type Component, createComponent, createMemo, For, Show } from "solid-js";
import type { MessageBarProps, MessageLayout, MessageMenuProps, MessageSurface } from "../api";

const MAX_TILES_PER_ROW = 3;

type ActionView<P extends Record<string, unknown>> = { id: string; view: Component<P> };

export const defaultMessageLayout: MessageLayout = (surface, _channelId, actions) =>
  actions.filter((action) => action.show.includes(surface));

function useArrangedActions(surface: MessageSurface, channelId: () => ChannelId) {
  const actions = usePoint("messages.action");
  const layouts = usePoint("messages.layout");
  return () =>
    layouts().reduce(
      (list, layout) => layout(surface, channelId(), list),
      actions().filter((action) => action[surface]),
    );
}

function useActionViews<S extends MessageSurface>(surface: S, channelId: () => ChannelId) {
  const arranged = useArrangedActions(surface, channelId);
  return createMemo(() =>
    arranged().flatMap((action) => {
      const view = action[surface];
      return view ? [{ id: action.id, view }] : [];
    }),
  );
}

function ActionViews<P extends Record<string, unknown>>(props: {
  views: ActionView<P>[];
  viewProps: P;
}) {
  return (
    <For each={props.views}>
      {(item) => (
        <Isolated name={`message action ${item.id}`}>
          {createComponent(item.view, props.viewProps)}
        </Isolated>
      )}
    </For>
  );
}

function evenColumns(count: number) {
  return Math.ceil(count / Math.ceil(count / MAX_TILES_PER_ROW));
}

export function BarActions(props: MessageBarProps) {
  const views = useActionViews("bar", () => props.channelId);
  return <ActionViews views={views()} viewProps={props} />;
}

export function MenuActions(props: MessageMenuProps) {
  const tiles = useActionViews("tile", () => props.channelId);
  const items = useActionViews("menu", () => props.channelId);
  return (
    <>
      <Show when={tiles().length > 0}>
        <div class="menu-tiles" style={{ "--tile-columns": evenColumns(tiles().length) }}>
          <ActionViews views={tiles()} viewProps={props} />
        </div>
      </Show>
      <ActionViews views={items()} viewProps={props} />
    </>
  );
}
