import {
  concat,
  nested,
  type Reader,
  read,
  text,
  uint,
} from "../../../../packages/plugins/src/huddles/client/chime/protobuf";

const RTC = Uint8Array.of(5);
const VIDEO = 2;
const SENT = { join: 1, leave: 9, mute: 16, subscribe: 3 } as const;
const PAYLOAD = { join: 4, leave: 11, mute: 17, subscribe: 6 } as const;

const frame = (type: number, ...parts: Uint8Array[]) =>
  concat(RTC, uint(1, 1), uint(2, type), ...parts);

export const server = {
  audioStatus: (status: number) => frame(20, nested(21, uint(1, status))),
  index: (...sources: { attendeeId: string; groupId: number; streamId: number }[]) =>
    frame(
      5,
      nested(
        8,
        ...sources.map(({ attendeeId, groupId, streamId }) =>
          nested(
            2,
            uint(1, streamId),
            uint(3, 600),
            uint(6, groupId),
            text(8, attendeeId),
            uint(9, VIDEO),
          ),
        ),
      ),
    ),
  joinAck: () =>
    frame(
      2,
      nested(
        5,
        nested(1, text(1, "user"), text(2, "pass"), text(4, "turn:turn.test")),
        uint(2, 25),
      ),
    ),
  leaveAck: () => frame(10),
  ping: (id: number) => frame(19, nested(20, uint(1, 1), uint(2, id))),
  subscribeAck: () => frame(4, nested(7, text(3, "v=0\r\n"))),
};

export class FakeSocket extends EventTarget {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readonly sent: Uint8Array[] = [];
  binaryType = "";
  readyState = 0;

  readonly url: string;
  readonly protocols: string[];

  constructor(url: string, protocols: string[]) {
    super();
    this.url = url;
    this.protocols = protocols;
    FakeSocket.all.push(this);
  }

  send(data: Uint8Array) {
    this.sent.push(data);
  }

  close(code = 1005) {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.dispatchEvent(Object.assign(new Event("close"), { code }));
  }

  open() {
    this.readyState = 1;
    this.dispatchEvent(new Event("open"));
  }

  receive(data: Uint8Array) {
    this.dispatchEvent(Object.assign(new Event("message"), { data: data.slice().buffer }));
  }

  frames(type: keyof typeof SENT): Reader[] {
    return this.sent
      .map((data) => read(data.subarray(1)))
      .filter((message) => message.uint(2) === SENT[type])
      .flatMap((message) => message.child(PAYLOAD[type]) ?? []);
  }
}
