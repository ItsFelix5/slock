import { service } from "@slock/core/solid";
import { decodeFrame, pingFrame, pongFrame, type ServerFrame } from "./frames";

const env = service("env");

const PING_MS = 10_000;
const MISSED_PONGS = 3;
const REPLY_TIMEOUT_MS = 15_000;
const LEAVE_ACK_MS = 2000;

type FrameOf<Type extends ServerFrame["type"]> = Extract<ServerFrame, { type: Type }>;

export interface Signaling {
  close(): void;
  leave(frame: Uint8Array<ArrayBuffer>): void;
  opened: Promise<void>;
  reply<Type extends ServerFrame["type"]>(type: Type): Promise<FrameOf<Type>>;
  send(frame: Uint8Array<ArrayBuffer>): void;
}

function socketUrl(base: string): string {
  const url = new URL(base);
  url.searchParams.set("X-Chime-Control-Protocol-Version", "3");
  url.searchParams.set("X-Amzn-Chime-Send-Close-On-Error", "1");
  return url.href;
}

const isType =
  <Type extends ServerFrame["type"]>(type: Type) =>
  (frame: ServerFrame): frame is FrameOf<Type> =>
    frame.type === type;

export function openSignaling(
  connection: { joinToken: string; signalingUrl: string },
  handlers: { onClose(code: number): void; onFrame(frame: ServerFrame): void },
): Signaling {
  // Chime takes the join token as a WebSocket subprotocol, there is no auth header
  const socket = new WebSocket(socketUrl(connection.signalingUrl), [
    "_aws_wt_session",
    connection.joinToken,
  ]);
  socket.binaryType = "arraybuffer";
  const waiting = new Set<{ offer(frame: ServerFrame): void; fail(): void }>();
  let unanswered = 0;
  let pingId = 0;
  let closed = false;
  let leaveTimer: ReturnType<typeof env.setTimeout> | undefined;

  const pings = env.setInterval(() => {
    if (socket.readyState !== WebSocket.OPEN) return;
    if (unanswered >= MISSED_PONGS) return finish(0);
    unanswered++;
    send(pingFrame(env.now(), ++pingId));
  }, PING_MS);

  function send(frame: Uint8Array<ArrayBuffer>) {
    if (socket.readyState === WebSocket.OPEN) socket.send(frame);
  }

  function shutDown() {
    closed = true;
    env.clearInterval(pings);
    env.clearTimeout(leaveTimer);
    for (const waiter of [...waiting]) waiter.fail();
    socket.close();
  }

  function finish(code: number) {
    if (closed) return;
    shutDown();
    handlers.onClose(code);
  }

  const opened = new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve());
    socket.addEventListener("close", () => reject(new Error("huddle server refused the call")));
  });
  opened.catch(() => {});
  socket.addEventListener("close", (event) => finish(event.code));
  socket.addEventListener("message", (event) => {
    const frame = decodeFrame(new Uint8Array(event.data));
    if (!frame || closed) return;
    if (frame.type === "leaveAck") return shutDown();
    if (frame.type === "ping") return send(pongFrame(env.now(), frame.id));
    if (frame.type === "pong") {
      unanswered = 0;
      return;
    }
    for (const waiter of [...waiting]) waiter.offer(frame);
    handlers.onFrame(frame);
  });

  return {
    close: () => {
      if (!closed) shutDown();
    },
    leave: (frame) => {
      send(frame);
      leaveTimer = env.setTimeout(shutDown, LEAVE_ACK_MS);
    },
    opened,
    reply: (type) =>
      new Promise((resolve, reject) => {
        const matches = isType(type);
        const settle = () => {
          env.clearTimeout(timer);
          waiting.delete(waiter);
        };
        const waiter = {
          fail: () => {
            settle();
            reject(new Error("huddle connection closed"));
          },
          offer: (frame: ServerFrame) => {
            if (!matches(frame)) return;
            settle();
            resolve(frame);
          },
        };
        const timer = env.setTimeout(waiter.fail, REPLY_TIMEOUT_MS);
        waiting.add(waiter);
      }),
    send,
  };
}
