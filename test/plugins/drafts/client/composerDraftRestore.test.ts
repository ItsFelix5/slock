import { afterEach, describe, expect, test } from "bun:test";
import { stamp } from "../../../support/slack";
import { blocks, mountReady, settle } from "./composerHarness";
import { entry } from "./draftSessionFacts";
import { fakeDraftServer } from "./fakeDraftServer";

describe("restoring a saved draft", () => {
  let server: Awaited<ReturnType<typeof fakeDraftServer>>;
  afterEach(() => server.restore());

  test("does not write it back until the user edits", async () => {
    server = await fakeDraftServer([entry("D1", { lastUpdatedTs: stamp("50") })]);
    const composer = await mountReady("C1");
    composer.env.advance(5000);
    await settle();
    const puts = () => server.calls.filter((call) => call.method === "PUT");
    expect(composer.current()).toEqual(blocks("text D1"));
    expect(puts()).toHaveLength(0);
    composer.setCurrent(blocks("text D1 edited"));
    composer.env.advance(5000);
    await settle();
    expect(puts()).toHaveLength(1);
    composer.dispose();
  });
});
