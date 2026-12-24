import type { Interface } from "../dbus/interface";
import { list, type Variant } from "../dbus/signature";

export type MenuItem = { label: string; run(): void };

type Props = [string, Variant][];

function itemProps(label: string): Props {
  return [
    ["label", { sig: "s", value: label }],
    ["enabled", { sig: "b", value: true }],
    ["visible", { sig: "b", value: true }],
    ["type", { sig: "s", value: "standard" }],
  ];
}

const ROOT_PROPS: Props = [["children-display", { sig: "s", value: "submenu" }]];

// com.canonical.dbusmenu for a flat list: id 0 is the menu itself, items count from 1.
export function menuInterface(items: MenuItem[]): Interface {
  const propsOf = (id: number) => (id === 0 ? ROOT_PROPS : itemProps(items[id - 1]?.label ?? ""));
  const child = (index: number): Variant => ({
    sig: "(ia{sv}av)",
    value: [index + 1, propsOf(index + 1), []],
  });
  const clicked = (id: unknown, event: unknown) => {
    if (event === "clicked") items[Number(id) - 1]?.run();
  };
  return {
    methods: {
      AboutToShow: { in: "i", out: "b", run: () => [false] },
      AboutToShowGroup: { in: "ai", out: "aiai", run: () => [[], []] },
      Event: {
        in: "isvu",
        out: "",
        run: ([id, event]) => {
          clicked(id, event);
          return [];
        },
      },
      EventGroup: {
        in: "a(isvu)",
        out: "ai",
        run: ([events]) => {
          for (const event of list(events)) clicked(...pair(list(event)));
          return [[]];
        },
      },
      GetGroupProperties: {
        in: "aias",
        out: "a(ia{sv})",
        run: ([ids]) => {
          const asked = list(ids).map(Number);
          const wanted = asked.length ? asked : [0, ...items.map((_, i) => i + 1)];
          return [wanted.map((id) => [id, propsOf(id)])];
        },
      },
      GetLayout: {
        in: "iias",
        out: "u(ia{sv}av)",
        run: ([, depth]) => [
          1,
          [0, ROOT_PROPS, Number(depth) === 0 ? [] : items.map((_, i) => child(i))],
        ],
      },
      GetProperty: {
        in: "is",
        out: "v",
        run: ([id, name]) => {
          const found = propsOf(Number(id)).find(([key]) => key === name);
          return [found?.[1] ?? { sig: "s", value: "" }];
        },
      },
    },
    name: "com.canonical.dbusmenu",
    properties: {
      IconThemePath: { get: () => [], sig: "as" },
      Status: { get: () => "normal", sig: "s" },
      TextDirection: { get: () => "ltr", sig: "s" },
      Version: { get: () => 3, sig: "u" },
    },
    signals: { ItemsPropertiesUpdated: "a(ia{sv})a(ias)", LayoutUpdated: "ui" },
  };
}

function pair([id, event]: unknown[]): [unknown, unknown] {
  return [id, event];
}
