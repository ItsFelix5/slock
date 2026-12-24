import { type Interface, introspect } from "./interface";
import { CALL, ERROR, frame, frameLength, type Message, parse, RETURN, SIGNAL } from "./message";

const DAEMON = "org.freedesktop.DBus";
const DAEMON_PATH = "/org/freedesktop/DBus";
const NO_REPLY_EXPECTED = 1;
const DO_NOT_QUEUE = 4;

type Socket = { write(data: Uint8Array): number; end(): unknown };
type Waiting = { resolve(body: unknown[]): void; reject(error: Error): void };
type Outgoing = Omit<Message, "flags" | "serial">;

export function sessionAddress(env: string | undefined, uid: number): string {
  for (const entry of (env ?? "").split(";")) {
    if (!entry.startsWith("unix:")) continue;
    const params = new Map(
      entry
        .slice("unix:".length)
        .split(",")
        .map((pair) => {
          const [key = "", value = ""] = pair.split("=");
          return [key, decodeURIComponent(value)];
        }),
    );
    const path = params.get("path");
    if (path) return path;
    const abstract = params.get("abstract");
    if (abstract) return `\0${abstract}`;
  }
  return `/run/user/${uid}/bus`;
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

// Just enough of D-Bus for a tray icon and notifications, so no native dependency is needed.
export class Bus {
  private socket: Socket | undefined;
  private serial = 0;
  private pending = new Map<number, Waiting>();
  private objects = new Map<string, Map<string, Interface>>();
  private signals = new Map<string, ((body: unknown[]) => void)[]>();
  private closers: (() => void)[] = [];
  private received: Uint8Array = new Uint8Array(0);
  private unsent: Uint8Array = new Uint8Array(0);
  private authenticated: Waiting | undefined;
  private closed = false;

  async open(path: string, uid: number) {
    const authed = new Promise<unknown[]>((resolve, reject) => {
      this.authenticated = { reject, resolve };
    });
    this.socket = await Bun.connect({
      socket: {
        close: () => this.shutdown(),
        data: (_, chunk) => this.receive(chunk),
        drain: () => this.flush(),
        error: () => this.shutdown(),
      },
      unix: path,
    });
    const hex = [...String(uid)].map((c) => c.charCodeAt(0).toString(16)).join("");
    this.write(new TextEncoder().encode(`\0AUTH EXTERNAL ${hex}\r\n`));
    await authed;
    await this.call(DAEMON, DAEMON_PATH, DAEMON, "Hello");
  }

  onClose(listener: () => void) {
    this.closers.push(listener);
  }

  close() {
    this.socket?.end();
    this.shutdown();
  }

  call(
    destination: string,
    path: string,
    iface: string,
    member: string,
    sig = "",
    args: unknown[] = [],
  ): Promise<unknown[]> {
    return new Promise((resolve, reject) => {
      if (this.closed) return reject(new Error("bus closed"));
      const message = { body: args, destination, interface: iface, member, path, sig };
      this.pending.set(this.serial + 1, { reject, resolve });
      this.send({ ...message, type: CALL });
    });
  }

  emit(path: string, iface: string, member: string, sig = "", args: unknown[] = []) {
    this.send({ body: args, interface: iface, member, path, sig, type: SIGNAL });
  }

  export(path: string, iface: Interface) {
    const at = this.objects.get(path) ?? new Map<string, Interface>();
    at.set(iface.name, iface);
    this.objects.set(path, at);
  }

  // With `first`, only signals whose first argument is that text are delivered at all.
  async subscribe(
    iface: string,
    member: string,
    listener: (body: unknown[]) => void,
    first?: string,
  ) {
    const key = `${iface}.${member}`;
    this.signals.set(key, [...(this.signals.get(key) ?? []), listener]);
    const filter = first === undefined ? "" : `,arg0='${first}'`;
    const rule = `type='signal',interface='${iface}',member='${member}'${filter}`;
    await this.call(DAEMON, DAEMON_PATH, DAEMON, "AddMatch", "s", [rule]);
  }

  // False when another process already owns the name.
  async requestName(name: string): Promise<boolean> {
    const args = [name, DO_NOT_QUEUE];
    const [reply] = await this.call(DAEMON, DAEMON_PATH, DAEMON, "RequestName", "su", args);
    return reply === 1;
  }

  private send(message: Outgoing) {
    const serial = ++this.serial;
    this.write(frame({ flags: 0, ...message, serial }));
  }

  private write(data: Uint8Array) {
    this.unsent = concat(this.unsent, data);
    this.flush();
  }

  private flush() {
    if (!(this.socket && this.unsent.length)) return;
    const written = this.socket.write(this.unsent);
    this.unsent = this.unsent.slice(Math.max(0, written));
  }

  private shutdown() {
    if (this.closed) return;
    this.closed = true;
    this.authenticated?.reject(new Error("bus closed"));
    for (const { reject } of this.pending.values()) reject(new Error("bus closed"));
    this.pending.clear();
    for (const listener of this.closers) listener();
  }

  private receive(chunk: Uint8Array) {
    this.received = concat(this.received, chunk);
    if (this.authenticated) this.finishAuth(this.authenticated);
    if (this.authenticated) return;
    for (;;) {
      const length = frameLength(this.received);
      if (length === undefined || this.received.length < length) return;
      const data = this.received.slice(0, length);
      this.received = this.received.slice(length);
      this.dispatch(parse(data));
    }
  }

  private finishAuth(waiting: Waiting) {
    const newline = this.received.indexOf("\n".charCodeAt(0));
    if (newline === -1) return;
    const line = new TextDecoder().decode(this.received.subarray(0, newline)).trim();
    this.received = this.received.slice(newline + 1);
    this.authenticated = undefined;
    if (!line.startsWith("OK")) return waiting.reject(new Error(`dbus auth failed: ${line}`));
    this.write(new TextEncoder().encode("BEGIN\r\n"));
    waiting.resolve([]);
  }

  private dispatch(message: Message) {
    if (message.type === CALL) return void this.handle(message);
    if (message.type === SIGNAL) {
      for (const listener of this.signals.get(`${message.interface}.${message.member}`) ?? [])
        listener(message.body);
      return;
    }
    const serial = message.replySerial ?? -1;
    const waiting = this.pending.get(serial);
    this.pending.delete(serial);
    if (message.type === RETURN) return waiting?.resolve(message.body);
    if (message.type !== ERROR) return;
    waiting?.reject(new Error(`${message.errorName}: ${String(message.body[0] ?? "")}`));
  }

  private reply(call: Message, sig: string, body: unknown[]) {
    if (call.flags & NO_REPLY_EXPECTED) return;
    this.send({ body, destination: call.sender, replySerial: call.serial, sig, type: RETURN });
  }

  private fail(call: Message, error: string, text: string) {
    if (call.flags & NO_REPLY_EXPECTED) return;
    const errorName = `${DAEMON}.Error.${error}`;
    const to = { destination: call.sender, replySerial: call.serial };
    this.send({ ...to, body: [text], errorName, sig: "s", type: ERROR });
  }

  private async handle(call: Message) {
    const interfaces = this.objects.get(call.path ?? "");
    if (!interfaces) return this.fail(call, "UnknownObject", `no object ${call.path}`);
    const { interface: name, member = "" } = call;
    if (name === `${DAEMON}.Introspectable` && member === "Introspect")
      return this.reply(call, "s", [introspect([...interfaces.values()])]);
    if (name === `${DAEMON}.Properties`) return this.properties(call, interfaces);
    const target = name
      ? interfaces.get(name)
      : [...interfaces.values()].find((i) => i.methods[member]);
    const method = target?.methods[member];
    if (!method) return this.fail(call, "UnknownMethod", `no method ${member}`);
    try {
      this.reply(call, method.out, await method.run(call.body));
    } catch (error) {
      this.fail(call, "Failed", String(error));
    }
  }

  private properties(call: Message, interfaces: Map<string, Interface>) {
    const [first, second] = call.body.map(String);
    const iface = interfaces.get(first ?? "");
    if (!iface) return this.fail(call, "UnknownInterface", first ?? "");
    if (call.member === "GetAll") {
      const all = Object.entries(iface.properties).map(([key, p]) => [
        key,
        { sig: p.sig, value: p.get() },
      ]);
      return this.reply(call, "a{sv}", [all]);
    }
    const property = iface.properties[second ?? ""];
    if (call.member !== "Get" || !property) return this.fail(call, "UnknownProperty", second ?? "");
    this.reply(call, "v", [{ sig: property.sig, value: property.get() }]);
  }
}

export async function connectSession(): Promise<Bus> {
  const uid = process.getuid?.() ?? 0;
  const bus = new Bus();
  await bus.open(sessionAddress(Bun.env.DBUS_SESSION_BUS_ADDRESS, uid), uid);
  return bus;
}
