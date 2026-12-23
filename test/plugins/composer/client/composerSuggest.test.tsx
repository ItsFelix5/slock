import { afterAll, beforeAll, expect, test } from "bun:test";
import { bootComposerHost, type ComposerFixture, mountComposer, settle } from "./composerHarness";

let composer: ComposerFixture;

beforeAll(async () => {
  await bootComposerHost();
  composer = await mountComposer();
});

afterAll(() => composer.dispose());

test("typing a trigger opens the suggestion list", async () => {
  composer.type(":ta");
  await settle();
  expect(document.querySelector(".composer-suggest-popover")).not.toBeNull();
});
