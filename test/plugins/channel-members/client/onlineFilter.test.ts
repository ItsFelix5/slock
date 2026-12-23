import { expect, test } from "bun:test";
import { person, startMembers } from "./membersHarness";

test("the online filter lists who is online without loading another page", async () => {
  const h = await startMembers({ presence: "active" });
  expect(h.members.filterCount("online")).toBe(1);
  h.members.setFilter("online");
  await h.settle();
  expect(h.members.filteredMembers()).toEqual([person]);
  expect(h.loads).toEqual(["people"]);
});

test("the online filter says when nobody is online", async () => {
  const h = await startMembers({ presence: "away" });
  h.members.setFilter("online");
  await h.settle();
  expect(h.members.filterCount("online")).toBe(0);
  expect(h.members.showEmpty()).toBe(true);
  expect(h.members.emptyLabel()).toBe("Nobody online.");
});
