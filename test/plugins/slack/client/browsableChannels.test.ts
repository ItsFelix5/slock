import { expect, test } from "bun:test";
import { mapBrowsableChannels } from "../../../../packages/plugins/src/slack/client/api/search";
import { ch } from "../../../support/slack";

test("only public channels the user has not joined are browsable", () => {
  const browsable = mapBrowsableChannels([
    { id: "C1", name: "open", topic: { value: "hello" } },
    { id: "C2", is_member: true, name: "joined" },
    { id: "C3", is_private: true, name: "secret" },
    { id: "C4", is_archived: true, name: "old" },
    { id: "G5", is_mpim: true, name: "mpdm-a--b-1" },
    { id: "D6", is_im: true },
  ]);
  expect(browsable.map((channel) => channel.id)).toEqual([ch("C1")]);
  expect(browsable[0]?.topic).toBe("hello");
});
