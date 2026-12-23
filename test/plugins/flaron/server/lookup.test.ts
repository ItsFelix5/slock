import { expect, test } from "bun:test";
import { reportFlaronChannelNames } from "../../../../packages/plugins/src/flaron/server/lookup";

test("a report Flaron refuses is a failure", async () => {
  const refused = () => Promise.resolve(new Response("down", { status: 503 }));
  await expect(reportFlaronChannelNames(["secret"], refused)).rejects.toThrow("503");
});

test("an accepted report resolves", async () => {
  const accepted = () => Promise.resolve(new Response(null, { status: 204 }));
  await expect(reportFlaronChannelNames(["secret"], accepted)).resolves.toBeUndefined();
});
