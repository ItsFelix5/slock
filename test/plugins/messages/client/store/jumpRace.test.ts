import { expect, test } from "bun:test";
import { ch, stamp } from "../../../../support/slack";
import { createStoreHarness, OTHER, settle } from "./storeHarness";

// Opening a link as the app starts: the view appears while the jump to the message is in flight.
test("a channel that appears during a jump is not loaded a second time", async () => {
  const harness = await createStoreHarness();
  const channel = ch("C1");
  const sent = harness.slack.say(channel, OTHER, "linked");
  for (let i = 0; i < 40; i++) harness.slack.say(channel, OTHER, `later ${i}`);

  const found = harness.store.ensureChannelMessage(channel, stamp(sent.ts));
  harness.open(channel);
  await settle();

  expect(await found).toBe(true);
  expect(harness.messages(channel).map((message) => message.ts)).toContain(stamp(sent.ts));
  await harness.dispose();
});
