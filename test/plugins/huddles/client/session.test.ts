import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { createSession } from "../../../../packages/plugins/src/huddles/client/chime/session";
import { partialService } from "../../../support/core";
import { startSlackHost } from "../../../support/slack";
import { installFakeBrowser } from "../../realtime/support/fakeBrowser";
import { FakeSocket, server } from "./chimeHarness";
import { audioReport, FakePeerConnection } from "./fakePeerConnection";

const MEDIA = {
  attendeeId: "me",
  audioHost: "audio:3478",
  joinToken: "token",
  signalingUrl: "wss://signal.test/control/m",
};

const real = {
  MediaStream: globalThis.MediaStream,
  RTCPeerConnection: globalThis.RTCPeerConnection,
  WebSocket: globalThis.WebSocket,
};
let env: ReturnType<typeof startSlackHost>;
let log: string[];

beforeEach(() => {
  env = startSlackHost();
  log = [];
  FakeSocket.all = [];
  FakePeerConnection.all = [];
  Object.assign(globalThis, {
    MediaStream: class {},
    RTCPeerConnection: FakePeerConnection,
    WebSocket: FakeSocket,
  });
});
afterEach(() => void Object.assign(globalThis, real));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function lastSocket(): FakeSocket {
  const socket = FakeSocket.all.at(-1);
  if (!socket) throw new Error("no socket opened");
  return socket;
}

function start() {
  const session = createSession(
    MEDIA,
    { audio: partialService<MediaStreamTrack>({}), muted: true },
    {
      onEnded: (ending) => void log.push(`ended:${ending}`),
      onQuality: (quality) => void log.push(`quality:${quality}`),
      onStatus: (status) => void log.push(status),
      onVideos: () => {},
    },
  );
  void session.connect();
  return session;
}

async function answer(socket = lastSocket()) {
  socket.open();
  await settle();
  socket.receive(server.joinAck());
  socket.receive(server.index());
  await settle();
  socket.receive(server.subscribeAck());
  await settle();
}

describe("connecting", () => {
  test("dials with the token as subprotocol, joins, then subscribes to audio", async () => {
    start();
    await answer();
    const socket = lastSocket();
    expect(socket.protocols).toEqual(["_aws_wt_session", "token"]);
    expect(socket.frames("join")[0]?.uint(1)).toBe(2);
    const [subscribe] = socket.frames("subscribe");
    expect(subscribe?.text(5)).toBe("audio:3478");
    expect(subscribe?.flag(7)).toBe(true);
    expect(subscribe?.text(4)).toContain("mozilla-chrome");
    expect(log).toEqual(["connected"]);
  });

  test("answers the server's pings", async () => {
    start();
    await answer();
    const before = lastSocket().sent.length;
    lastSocket().receive(server.ping(7));
    expect(lastSocket().sent).toHaveLength(before + 1);
  });
});

describe("video", () => {
  test("a new camera resubscribes with its stream at the right section", async () => {
    start();
    await answer();
    lastSocket().receive(server.index({ attendeeId: "ana", groupId: 4, streamId: 44 }));
    await settle();
    const subscribe = lastSocket().frames("subscribe").at(-1);
    expect(subscribe?.text(4)).toContain("a=recvonly");
    expect(subscribe?.child(9)?.text(2)).toBe("ana");
    expect(subscribe?.child(9)?.text(1)).toBe("2");
  });

  test("an index without changes stays quiet", async () => {
    start();
    await answer();
    lastSocket().receive(server.index());
    await settle();
    expect(lastSocket().frames("subscribe")).toHaveLength(1);
  });

  test("a camera that turns off stops its receiver", async () => {
    start();
    await answer();
    lastSocket().receive(server.index({ attendeeId: "ana", groupId: 4, streamId: 44 }));
    await settle();
    lastSocket().receive(server.subscribeAck());
    await settle();
    lastSocket().receive(server.index());
    await settle();
    expect(FakePeerConnection.all[0]?.transceivers.at(-1)?.stopped).toBe(true);
  });
});

describe("losing the connection", () => {
  test("redials at once and keeps the call", async () => {
    start();
    await answer();
    lastSocket().close(1006);
    expect(log).toEqual(["connected", "reconnecting"]);
    await answer();
    expect(FakeSocket.all).toHaveLength(2);
    expect(log).toEqual(["connected", "reconnecting", "connected"]);
  });

  test("failed media redials too", async () => {
    start();
    await answer();
    FakePeerConnection.all[0]?.become("failed");
    expect(log.at(-1)).toBe("reconnecting");
  });

  test("a silent server counts as gone", async () => {
    start();
    await answer();
    env.advance(45_000);
    expect(log.at(-1)).toBe("reconnecting");
  });

  test("gives up after a minute of failures", async () => {
    const warnings = spyOn(console, "warn").mockImplementation(() => {});
    start();
    for (let round = 0; round < 40 && !log.includes("ended:dropped"); round++) {
      lastSocket().close(1006);
      await settle();
      env.advance(8000);
      await settle();
    }
    expect(log).toEqual(["ended:dropped"]);
    warnings.mockRestore();
  });
});

describe("ending", () => {
  test.each([
    ["the huddle closes", (socket: FakeSocket) => socket.close(4410), "ended:ended"],
    [
      "you get removed",
      (socket: FakeSocket) => socket.receive(server.audioStatus(411)),
      "ended:removed",
    ],
    [
      "you join elsewhere",
      (socket: FakeSocket) => socket.receive(server.audioStatus(301)),
      "ended:elsewhere",
    ],
  ])("%s without redialing", async (_name, hangUp, expected) => {
    start();
    await answer();
    hangUp(lastSocket());
    await settle();
    expect(log).toEqual(["connected", expected]);
    expect(FakeSocket.all).toHaveLength(1);
  });

  test("leaving waits for the server's goodbye before hanging up", async () => {
    const session = start();
    await answer();
    session.leave();
    expect(lastSocket().frames("leave")).toHaveLength(1);
    expect(lastSocket().readyState).toBe(1);
    expect(log).toEqual(["connected", "ended:left"]);
    lastSocket().receive(server.leaveAck());
    expect(lastSocket().readyState).toBe(3);
    expect(env.pendingTimers()).toBe(0);
  });

  test("leaving hangs up anyway when the server stays silent", async () => {
    const session = start();
    await answer();
    session.leave();
    env.advance(2000);
    expect(lastSocket().readyState).toBe(3);
    expect(env.pendingTimers()).toBe(0);
  });

  test("leaving while still dialing never connects", async () => {
    const session = start();
    session.leave();
    await settle();
    env.advance(60_000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(log).toEqual(["ended:left"]);
  });
});

async function sampleLink(seconds: number, report: (second: number) => Map<string, object>) {
  for (let second = 1; second <= seconds; second++) {
    const peer = FakePeerConnection.all.at(-1);
    if (peer) peer.report = report(second);
    env.advance(1000);
    await settle();
  }
}

describe("link health", () => {
  let browser: ReturnType<typeof installFakeBrowser>;
  beforeEach(() => {
    browser = installFakeBrowser({ online: true });
  });
  afterEach(() => browser.restore());

  test("audio that stops arriving redials after 15 seconds", async () => {
    start();
    await answer();
    await sampleLink(14, () => audioReport(100));
    expect(log).toEqual(["connected"]);
    await sampleLink(2, () => audioReport(100));
    expect(log.at(-1)).toBe("reconnecting");
  });

  test("a steady stream keeps the call", async () => {
    start();
    await answer();
    await sampleLink(25, (second) => audioReport(50 * second));
    expect(log).toEqual(["connected"]);
  });

  test("loss shows as poor and widens the jitter buffer until it clears", async () => {
    start();
    await answer();
    const target = () => FakePeerConnection.all[0]?.transceivers[0]?.receiver.jitterBufferTarget;
    await sampleLink(6, (second) => audioReport(40 * second, 10 * second));
    expect(log.at(-1)).toBe("quality:poor");
    expect(target()).toBe(160);
    await sampleLink(14, (second) => audioReport(240 + 50 * second, 60));
    expect(log.at(-1)).toBe("quality:good");
    expect(target()).toBe(null);
  });

  test("coming back online redials once", async () => {
    start();
    await answer();
    browser.goOnline();
    expect(log.at(-1)).toBe("reconnecting");
  });

  test("a finished call ignores the network coming back", async () => {
    const session = start();
    await answer();
    session.leave();
    browser.goOnline();
    expect(log).toEqual(["connected", "ended:left"]);
    expect(FakeSocket.all).toHaveLength(1);
  });
});
