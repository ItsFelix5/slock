import { expect, test } from "bun:test";
import desktop from "../../../packages/plugins/src/desktop/plugin.json";

const source = (id: string) =>
  Bun.file(new URL(`../../../packages/plugins/src/${id}/client/index.tsx`, import.meta.url));

// The app is somebody's whole instance, so installing it alone must give them a way in.
test("brings a way to sign in with it", async () => {
  const ways = await Promise.all(
    desktop.requires.map(async (id) => {
      const file = source(id);
      return (await file.exists()) && (await file.text()).includes('ctx.add("account.connect"');
    }),
  );
  expect(ways).toContain(true);
});
