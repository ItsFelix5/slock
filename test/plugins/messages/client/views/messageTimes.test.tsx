import { afterEach, expect, test } from "bun:test";
import { createHost, setClockSource } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import { createSignal, flush } from "solid-js";
import SystemMessageContent from "../../../../../packages/plugins/src/messages/client/views/parts/SystemMessageContent";
import { createFakeEnv } from "../../../../support/core";
import { mount, unmountAll } from "../../../../support/dom";
import { ch, stamp } from "../../../../support/slack";
import { message } from "../messageFixture";

afterEach(() => {
  unmountAll();
  setClockSource(() => true);
});

const afternoon = stamp(`${new Date(2026, 0, 15, 14, 5).getTime() / 1000}.000100`);
const [twentyFour, setTwentyFour] = createSignal(true);

test("a shown message time follows the clock setting without being mapped again", () => {
  setHost(createHost({ env: createFakeEnv(), reactive: solidReactive }));
  setClockSource(twentyFour);
  const row = mount(() => (
    <SystemMessageContent
      channelId={ch("C1")}
      msg={message(afternoon, { kind: "system", text: "joined" })}
    />
  ));
  const time = () => row.querySelector(".message-time")?.textContent;
  expect(time()).toBe("14:05");
  setTwentyFour(false);
  flush();
  expect(time()).toBe("2:05 PM");
});
