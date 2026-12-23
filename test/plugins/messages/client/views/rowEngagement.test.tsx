import { afterEach, expect, test } from "bun:test";
import { flush } from "solid-js";
import { createRowEngagement } from "../../../../../packages/plugins/src/messages/client/views/createRowEngagement";
import { mount, unmountAll } from "../../../../support/dom";

afterEach(unmountAll);

function Row(props: { id: string }) {
  const { engaged, events, rowRef } = createRowEngagement();
  return (
    <div class={["message-row", { engaged: engaged() }]} id={props.id} ref={rowRef} {...events}>
      <span class="inner">text</span>
    </div>
  );
}

function setup() {
  const host = mount(() => (
    <>
      <Row id="a" />
      <Row id="b" />
      <p id="outside">outside</p>
    </>
  ));
  const el = (selector: string) => host.querySelector(selector);
  const move = (from: Element | null, to: Element | null) => {
    from?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: to }));
    to?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: from }));
    flush();
  };
  const engaged = () => [...host.querySelectorAll(".engaged")].map((row) => row.id);
  return { el, move, engaged };
}

test("hovering a row engages it and leaving to outside disengages it", () => {
  const { el, move, engaged } = setup();
  move(el("#outside"), el("#a .inner"));
  expect(engaged()).toEqual(["a"]);
  move(el("#a .inner"), el("#outside"));
  expect(engaged()).toEqual([]);
});

test("moving between a row and its children keeps it engaged", () => {
  const { el, move, engaged } = setup();
  move(null, el("#a"));
  move(el("#a"), el("#a .inner"));
  expect(engaged()).toEqual(["a"]);
  move(el("#a .inner"), el("#a"));
  expect(engaged()).toEqual(["a"]);
});

test("moving to another row hands engagement over", () => {
  const { el, move, engaged } = setup();
  move(null, el("#a .inner"));
  move(el("#a .inner"), el("#b .inner"));
  expect(engaged()).toEqual(["b"]);
});

test("leaving the window disengages the row", () => {
  const { el, move, engaged } = setup();
  move(null, el("#a"));
  move(el("#a .inner"), null);
  expect(engaged()).toEqual([]);
});
