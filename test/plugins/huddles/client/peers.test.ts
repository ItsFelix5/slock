import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import {
  AWARENESS_TOPIC,
  awarenessQuery,
} from "../../../../packages/plugins/src/huddles/client/call/peerMessages";
import { createFakeEnv, type FakeEnv } from "../../../support/core";
import { uid } from "../../../support/slack";

let env: FakeEnv;
let host: ReturnType<typeof createHost>;

beforeEach(() => {
  env = createFakeEnv();
  host = createHost({ env, reactive: solidReactive });
  setHost(host);
});

afterEach(() => host.stop());

const self = { attendeeId: "me", roomId: "R1", userId: uid("U1") };
const peer = { attendeeId: "ana", roomId: "R1", userId: uid("U2") };

async function startPeers() {
  const { createPeers } = await import(
    "../../../../packages/plugins/src/huddles/client/call/peers"
  );
  const sent: string[] = [];
  const peers = createPeers({
    onKicked: () => {},
    onMuteRequest: () => {},
    send: (topic) => sent.push(topic),
  });
  peers.start(self);
  sent.length = 0;
  const ask = () =>
    peers.receive({
      data: awarenessQuery(peer),
      senderAttendeeId: peer.attendeeId,
      senderExternalId: "T1-R1-U2",
      topic: AWARENESS_TOPIC,
    });
  return { ask, peers, sent };
}

describe("awareness queries", () => {
  test("a join burst gets one answer", async () => {
    const { ask, sent } = await startPeers();
    ask();
    ask();
    ask();
    expect(sent).toEqual([AWARENESS_TOPIC]);
  });

  test("a later query is answered again", async () => {
    const { ask, sent } = await startPeers();
    ask();
    env.advance(501);
    ask();
    expect(sent).toEqual([AWARENESS_TOPIC, AWARENESS_TOPIC]);
  });
});
