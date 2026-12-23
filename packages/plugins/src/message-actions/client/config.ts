import type {
  MessageAction,
  MessageLayout,
  MessageSurface,
} from "@slock/plugins/messages/client/api";
import { createLocalPref } from "@slock/plugins/slack/client/api/localPref";
import type { ChannelId } from "@slock/types";

type Places = Partial<Record<MessageSurface, boolean>>;
type PlaceMap = Record<string, Places>;
type ChannelException = { channelId: ChannelId; places: PlaceMap };
type Config = { order: string[]; places: PlaceMap; channels: ChannelException[] };

const EMPTY: Config = { channels: [], order: [], places: {} };

function withPlace(map: PlaceMap, id: string, surface: MessageSurface, value: boolean | undefined) {
  const places: Places = { ...map[id], [surface]: value };
  const empty = Object.values(places).every((value) => value === undefined);
  const rest = Object.fromEntries(Object.entries(map).filter(([key]) => key !== id));
  return empty ? rest : { ...rest, [id]: places };
}

export function createActionConfig() {
  const [config, persist] = createLocalPref<Config>("messageActions", EMPTY);

  const exception = (channelId: ChannelId) =>
    config().channels.find((entry) => entry.channelId === channelId);

  const base = (action: MessageAction, surface: MessageSurface) =>
    config().places[action.id]?.[surface] ?? action.show.includes(surface);

  function placed(action: MessageAction, surface: MessageSurface, channelId?: ChannelId) {
    const override =
      channelId === undefined ? undefined : exception(channelId)?.places[action.id]?.[surface];
    return override ?? base(action, surface);
  }

  function rank(id: string) {
    const index = config().order.indexOf(id);
    return index < 0 ? config().order.length : index;
  }

  const ordered = (actions: MessageAction[]) =>
    [...actions].sort((a, b) => rank(a.id) - rank(b.id));

  const tiled = (action: MessageAction, channelId: ChannelId) =>
    !!action.tile && placed(action, "tile", channelId);

  const visible = (action: MessageAction, surface: MessageSurface, channelId: ChannelId) =>
    surface === "bar"
      ? placed(action, "bar", channelId)
      : placed(action, "menu", channelId) && tiled(action, channelId) === (surface === "tile");

  const layout: MessageLayout = (surface, channelId, actions) =>
    ordered(actions.filter((action) => visible(action, surface, channelId)));

  function setPlaced(
    action: MessageAction,
    surface: MessageSurface,
    value: boolean,
    channelId?: ChannelId,
  ) {
    const current = config();
    if (channelId === undefined) {
      const places = withPlace(
        current.places,
        action.id,
        surface,
        value === action.show.includes(surface) ? undefined : value,
      );
      persist({ ...current, places });
      return;
    }
    persist({
      ...current,
      channels: current.channels.map((entry) =>
        entry.channelId === channelId
          ? {
              ...entry,
              places: withPlace(
                entry.places,
                action.id,
                surface,
                value === base(action, surface) ? undefined : value,
              ),
            }
          : entry,
      ),
    });
  }

  function move(actions: MessageAction[], id: string, step: -1 | 1) {
    const ids = ordered(actions).map((action) => action.id);
    const from = ids.indexOf(id);
    ids.splice(from + step, 0, ...ids.splice(from, 1));
    persist({ ...config(), order: ids });
  }

  return {
    addChannel: (channelId: ChannelId) =>
      persist({ ...config(), channels: [...config().channels, { channelId, places: {} }] }),
    channelIds: () => config().channels.map((entry) => entry.channelId),
    layout,
    move,
    ordered,
    placed,
    removeChannel: (channelId: ChannelId) =>
      persist({
        ...config(),
        channels: config().channels.filter((entry) => entry.channelId !== channelId),
      }),
    reset: () => persist(EMPTY),
    setPlaced,
  };
}
