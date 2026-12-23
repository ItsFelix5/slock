type Transceiver = {
  direction: string;
  kind: string;
  mid: string | null;
  receiver: { jitterBufferTarget: number | null };
  sender: object;
  stop(): void;
  stopped: boolean;
};

const createTransceiver = (kind: string, direction: string): Transceiver => ({
  direction,
  kind,
  mid: null,
  receiver: { jitterBufferTarget: null },
  sender: {
    getParameters: () => ({ encodings: [] }),
    replaceTrack: () => Promise.resolve(),
    setParameters: () => Promise.resolve(),
  },
  stop() {
    this.stopped = true;
    this.direction = "inactive";
  },
  stopped: false,
});

export class FakePeerConnection extends EventTarget {
  static all: FakePeerConnection[] = [];
  readonly transceivers: Transceiver[] = [];
  connectionState = "new";
  iceGatheringState = "new";
  localDescription: { sdp: string } | null = null;
  report = new Map<string, object>();

  constructor() {
    super();
    FakePeerConnection.all.push(this);
  }

  addTransceiver(kind: string, { direction }: { direction: string }) {
    const transceiver = createTransceiver(kind, direction);
    this.transceivers.push(transceiver);
    return transceiver;
  }

  createOffer() {
    const sections = this.transceivers.map(({ direction, kind }, index) =>
      [`m=${kind} 9 X 96`, `a=mid:${index}`, `a=${direction}`].join("\r\n"),
    );
    return Promise.resolve({ sdp: `v=0\r\no=- 1 1\r\n${sections.join("\r\n")}\r\n` });
  }

  setLocalDescription(offer: { sdp: string }) {
    this.localDescription = offer;
    for (const [index, transceiver] of this.transceivers.entries()) transceiver.mid = `${index}`;
    queueMicrotask(() =>
      this.dispatchEvent(
        Object.assign(new Event("icecandidate"), { candidate: { candidate: "typ relay" } }),
      ),
    );
    return Promise.resolve();
  }

  setRemoteDescription() {
    queueMicrotask(() => this.become("connected"));
    return Promise.resolve();
  }

  getStats() {
    return Promise.resolve(this.report);
  }

  become(state: string) {
    this.connectionState = state;
    this.dispatchEvent(new Event("connectionstatechange"));
  }

  close() {
    this.connectionState = "closed";
  }
}

export const audioReport = (received: number, lost = 0) =>
  new Map<string, object>([
    [
      "in",
      {
        bytesReceived: received * 80,
        kind: "audio",
        packetsLost: lost,
        packetsReceived: received,
        type: "inbound-rtp",
      },
    ],
  ]);
