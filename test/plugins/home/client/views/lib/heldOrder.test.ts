import { describe, expect, test } from "bun:test";
import { createRoot, createSignal, flush } from "solid-js";
import { useHeldOrder } from "../../../../../../packages/plugins/src/home/client/views/lib/heldOrder";

describe("useHeldOrder", () => {
  test("follows the source while released", () => {
    const [ids, setIds] = createSignal(["a", "b"]);
    const root = createRoot((stop) => ({ order: useHeldOrder(() => false, ids), stop }));
    expect(root.order()).toEqual(["a", "b"]);
    setIds(["b", "a"]);
    flush();
    expect(root.order()).toEqual(["b", "a"]);
    root.stop();
  });

  test("freezes positions while held, appends new rows, then snaps on release", () => {
    const [held, setHeld] = createSignal(false);
    const [ids, setIds] = createSignal(["a", "b", "c"]);
    const order = createRoot((stop) => ({ order: useHeldOrder(held, ids), stop }));
    expect(order.order()).toEqual(["a", "b", "c"]);
    setHeld(true);
    flush();
    setIds(["d", "c", "b", "a"]);
    flush();
    expect(order.order()).toEqual(["a", "b", "c", "d"]);
    setIds(["d", "c", "a"]);
    flush();
    expect(order.order()).toEqual(["a", "c", "d"]);
    setHeld(false);
    flush();
    expect(order.order()).toEqual(["d", "c", "a"]);
    order.stop();
  });
});
