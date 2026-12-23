import { expect, test } from "bun:test";
import { setProfileFields } from "../../../../packages/plugins/src/users/client/requests";
import { createFakeEnv } from "../../../support/core";
import { jsonReply, startQueryHost } from "../../../support/queryHost";

async function savesAs(held: object) {
  const env = createFakeEnv();
  await startQueryHost(env);
  env.fetch.respond("/api/profile", () => jsonReply({ ok: true, profile: held }));
}

test("a reply holding the title that was sent is a save", async () => {
  await savesAs({ title: " Engineer " });
  await setProfileFields({ title: "Engineer" });
});

test("a reply still holding the old title is a failure", async () => {
  await savesAs({ title: "Old" });
  await expect(setProfileFields({ title: "Engineer" })).rejects.toThrow("Slack didn't save that.");
});

test("a reply without a profile is not judged", async () => {
  const env = createFakeEnv();
  await startQueryHost(env);
  env.fetch.respond("/api/profile", () => jsonReply({ ok: true }));
  await setProfileFields({ title: "Engineer" });
});

test("fields that were not sent are not compared", async () => {
  await savesAs({ real_name: "Someone", title: "Old" });
  await setProfileFields({ fullName: "Someone" });
});
