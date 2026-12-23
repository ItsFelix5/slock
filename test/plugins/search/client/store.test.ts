import { expect, test } from "bun:test";
import { parseChannelId } from "@slock/slack";
import { flush } from "solid-js";
import { createSearchStore } from "../../../../packages/plugins/src/search/client/store";

test("opening without a query keeps the last search and selects it", () => {
  let shown = 0;
  const store = createSearchStore({ showScreen: () => shown++ });
  store.openSearch("hello", { inChannelId: parseChannelId("C1") });
  flush();
  expect(store.saved().query).toBe("hello in:<#C1>");
  expect(store.opened().selectAll).toBe(false);
  const revision = store.revision();

  store.openSearch("");
  flush();
  expect(store.saved().query).toBe("hello in:<#C1>");
  expect(store.revision()).toBe(revision);
  expect(store.opened()).toEqual({ count: 2, selectAll: true });
  expect(shown).toBe(2);
});
