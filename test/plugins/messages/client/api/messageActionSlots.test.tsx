import { afterEach, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import { flush } from "solid-js";
import type { MessageAction } from "../../../../../packages/plugins/src/messages/client/api";
import {
  BarActions,
  defaultMessageLayout,
  MenuActions,
} from "../../../../../packages/plugins/src/messages/client/api/messageActionSlots";
import { simpleAction } from "../../../../../packages/plugins/src/messages/client/api/simpleAction";
import { createFakeEnv } from "../../../../support/core";
import { mount, unmountAll } from "../../../../support/dom";
import { ch } from "../../../../support/slack";
import { message, slackTs } from "../messageFixture";

afterEach(unmountAll);

const label = (id: string, show: MessageAction["show"]): MessageAction => ({
  icon: "bug",
  id,
  label: id,
  menu: () => <div class="item">{id}</div>,
  bar: () => <div class="item">{id}</div>,
  show,
});

async function start(setup: (add: (action: MessageAction, order: number) => void) => void) {
  const host = createHost({ env: createFakeEnv(), reactive: solidReactive });
  setHost(host);
  await host.register({
    id: "messages",
    setup: (ctx) => {
      ctx.add("messages.layout", defaultMessageLayout, { id: "messages.layout" });
      setup((action, order) => ctx.add("messages.action", action, { order }));
    },
  });
  return host;
}

const msg = message(slackTs(1));
const menuProps = { channelId: ch("C1"), close: () => {}, msg, onEditRequest: () => {} };
const texts = (root: HTMLElement) => [...root.querySelectorAll(".item")].map((n) => n.textContent);

describe("message action slots", () => {
  test("each surface shows its own actions in registration order", async () => {
    const host = await start((add) => {
      add(label("late", ["menu"]), 20);
      add(label("both", ["bar", "menu"]), 10);
      add(label("hover", ["bar"]), 0);
    });
    const menu = mount(() => <MenuActions {...menuProps} />);
    const bar = mount(() => (
      <BarActions
        {...menuProps}
        onToggleReactionPicker={() => {}}
        reactionPickerTs={() => null}
        rowFocused={() => false}
      />
    ));
    flush();
    expect(texts(menu)).toEqual(["both", "late"]);
    expect(texts(bar)).toEqual(["hover", "both"]);
    await host.stop();
  });

  test("a layout with the same id replaces the default one", async () => {
    const host = await start((add) => {
      add(label("a", ["menu"]), 0);
      add(label("b", ["menu"]), 1);
    });
    await host.register({
      id: "arranger",
      requires: ["messages"],
      setup: (ctx) =>
        ctx.add("messages.layout", (_surface, _channel, actions) => actions.toReversed(), {
          id: "messages.layout",
        }),
    });
    const menu = mount(() => <MenuActions {...menuProps} />);
    flush();
    expect(texts(menu)).toEqual(["b", "a"]);
    await host.stop();
  });

  test("simple actions close the menu, run, and hide on deleted messages", async () => {
    const calls: string[] = [];
    const action = simpleAction({
      icon: "bug",
      id: "simple",
      label: "Do it",
      run: () => calls.push("run"),
      show: ["menu"],
    });
    const host = await start((add) => add(action, 0));
    const live = mount(() => <MenuActions {...menuProps} close={() => calls.push("close")} />);
    const gone = mount(() => (
      <MenuActions {...menuProps} msg={message(slackTs(2), { deleted: true })} />
    ));
    flush();
    expect(gone.querySelector("button")).toBeNull();
    live.querySelector("button")?.click();
    expect(calls).toEqual(["close", "run"]);
    await host.stop();
  });
});
