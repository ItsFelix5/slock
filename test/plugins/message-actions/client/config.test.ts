import { describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import { createRoot, flush } from "solid-js";
import type { MessageAction } from "../../../../packages/plugins/src/messages/client/api";
import { createFakeEnv } from "../../../support/core";
import { ch } from "../../../support/slack";

setHost(createHost({ env: createFakeEnv(), reactive: solidReactive }));
const { createActionConfig } = await import(
  "../../../../packages/plugins/src/message-actions/client/config"
);

const action = (id: string, show: MessageAction["show"]): MessageAction => ({
  icon: "bug",
  id,
  label: id,
  menu: () => null,
  bar: () => null,
  show,
});

const edit = action("edit", ["bar", "menu"]);
const copy = action("copy", ["menu"]);
const pin = action("pin", ["menu"]);
const all = [edit, copy, pin];
const ids = (list: MessageAction[]) => list.map((a) => a.id);

function setup() {
  const config = createRoot(() => createActionConfig());
  config.reset();
  flush();
  return config;
}

describe("message action layout", () => {
  test("defaults follow each action's own places and registration order", () => {
    const config = setup();
    expect(ids(config.layout("bar", ch("C1"), all))).toEqual(["edit"]);
    expect(ids(config.layout("menu", ch("C1"), all))).toEqual(["edit", "copy", "pin"]);
  });

  test("moving an action to the hover bar leaves the menu alone", () => {
    const config = setup();
    config.setPlaced(copy, "bar", true);
    flush();
    flush();
    expect(ids(config.layout("bar", ch("C1"), all))).toEqual(["edit", "copy"]);
    expect(ids(config.layout("menu", ch("C1"), all))).toEqual(["edit", "copy", "pin"]);
  });

  test("moving reorders every surface and unlisted actions go last", () => {
    const config = setup();
    config.move(all, "pin", -1);
    flush();
    config.move(all, "pin", -1);
    flush();
    flush();
    expect(ids(config.layout("menu", ch("C1"), all))).toEqual(["pin", "edit", "copy"]);
    const extra = action("extra", ["menu"]);
    expect(ids(config.layout("menu", ch("C1"), [...all, extra]))).toEqual([
      "pin",
      "edit",
      "copy",
      "extra",
    ]);
  });

  test("a channel exception only applies to that channel", () => {
    const config = setup();
    config.addChannel(ch("C2"));
    flush();
    config.setPlaced(copy, "menu", false, ch("C2"));
    flush();
    flush();
    expect(ids(config.layout("menu", ch("C2"), all))).toEqual(["edit", "pin"]);
    expect(ids(config.layout("menu", ch("C1"), all))).toEqual(["edit", "copy", "pin"]);
  });

  test("a channel exception matching the global setting is dropped", () => {
    const config = setup();
    config.addChannel(ch("C2"));
    flush();
    config.setPlaced(copy, "menu", false, ch("C2"));
    flush();
    config.setPlaced(copy, "menu", true, ch("C2"));
    flush();
    config.setPlaced(copy, "menu", false);
    flush();
    flush();
    expect(ids(config.layout("menu", ch("C2"), all))).toEqual(["edit", "pin"]);
    config.setPlaced(copy, "menu", true);
    flush();
    flush();
    expect(ids(config.layout("menu", ch("C2"), all))).toEqual(["edit", "copy", "pin"]);
  });

  test("removing a channel and resetting restore the defaults", () => {
    const config = setup();
    config.addChannel(ch("C2"));
    flush();
    config.setPlaced(copy, "menu", false, ch("C2"));
    flush();
    config.removeChannel(ch("C2"));
    flush();
    flush();
    expect(config.channelIds()).toEqual([]);
    expect(ids(config.layout("menu", ch("C2"), all))).toEqual(["edit", "copy", "pin"]);
    config.setPlaced(pin, "menu", false);
    flush();
    config.reset();
    flush();
    expect(ids(config.layout("menu", ch("C1"), all))).toEqual(["edit", "copy", "pin"]);
  });
});

describe("message action tiles", () => {
  const link: MessageAction = { ...action("link", ["menu"]), tile: () => null };
  const withTile = [edit, link, pin];

  test("tiles are off until configured", () => {
    const config = setup();
    expect(ids(config.layout("tile", ch("C1"), [link]))).toEqual([]);
    expect(ids(config.layout("menu", ch("C1"), withTile))).toEqual(["edit", "link", "pin"]);
  });

  test("a tiled action leaves the menu list", () => {
    const config = setup();
    config.setPlaced(link, "tile", true);
    flush();
    flush();
    expect(ids(config.layout("tile", ch("C1"), [link]))).toEqual(["link"]);
    expect(ids(config.layout("menu", ch("C1"), withTile))).toEqual(["edit", "pin"]);
  });

  test("tiles need the menu", () => {
    const config = setup();
    config.setPlaced(link, "tile", true);
    config.setPlaced(link, "menu", false);
    flush();
    flush();
    expect(ids(config.layout("tile", ch("C1"), [link]))).toEqual([]);
    expect(ids(config.layout("menu", ch("C1"), withTile))).toEqual(["edit", "pin"]);
  });

  test("an action without a tile view stays in the menu", () => {
    const config = setup();
    config.setPlaced(pin, "tile", true);
    flush();
    flush();
    expect(ids(config.layout("menu", ch("C1"), withTile))).toEqual(["edit", "link", "pin"]);
  });
});
