import { expect, spyOn, test } from "bun:test";
import { logUnknown } from "../../packages/core/src/util/logUnknown";

test("logs each unknown thing once, by type", () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  logUnknown("block", { text: "private", type: "hologram" });
  logUnknown("block", "hologram");
  expect(warn.mock.calls).toEqual([["unknown block: hologram"]]);
  warn.mockRestore();
});

test("describes the sample by shape, never by value", () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  logUnknown("attachment field", "children", [{ text: "private" }]);
  logUnknown("attachment field", "is_forwarded", true);
  logUnknown("gateway event", "channel_contextbar", { channel: "C1", text: "private", type: "x" });
  expect(warn.mock.calls).toEqual([
    ["unknown attachment field: children array(1)"],
    ["unknown attachment field: is_forwarded boolean"],
    ["unknown gateway event: channel_contextbar { channel, text, type }"],
  ]);
  warn.mockRestore();
});
