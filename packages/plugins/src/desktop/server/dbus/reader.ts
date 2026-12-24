import { alignOf, split, type Variant } from "./signature";

export class Reader {
  at = 0;
  private data: Uint8Array;
  private view: DataView;

  constructor(data: Uint8Array) {
    this.data = data;
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  align(n: number) {
    while (this.at % n) this.at++;
  }

  private take<T>(size: number, read: (at: number) => T): T {
    this.align(size);
    const result = read(this.at);
    this.at += size;
    return result;
  }

  byte(): number {
    return this.data[this.at++] ?? 0;
  }

  uint32(): number {
    return this.take(4, (at) => this.view.getUint32(at, true));
  }

  private text(length: number): string {
    const value = new TextDecoder().decode(this.data.subarray(this.at, this.at + length));
    this.at += length + 1;
    return value;
  }

  read(sig: string): unknown {
    const [c] = sig;
    const { view } = this;
    if (c === "y") return this.byte();
    if (c === "b") return this.uint32() !== 0;
    if (c === "n") return this.take(2, (at) => view.getInt16(at, true));
    if (c === "q") return this.take(2, (at) => view.getUint16(at, true));
    if (c === "i") return this.take(4, (at) => view.getInt32(at, true));
    if (c === "u") return this.uint32();
    if (c === "x") return Number(this.take(8, (at) => view.getBigInt64(at, true)));
    if (c === "t") return Number(this.take(8, (at) => view.getBigUint64(at, true)));
    if (c === "d") return this.take(8, (at) => view.getFloat64(at, true));
    if (c === "s" || c === "o") return this.text(this.uint32());
    if (c === "g") return this.text(this.byte());
    if (c === "v") return this.variant();
    if (c === "a") return this.array(sig.slice(1));
    if (c !== "(" && c !== "{") throw new Error(`dbus: cannot read ${sig}`);
    this.align(8);
    return split(sig.slice(1, -1)).map((part) => this.read(part));
  }

  variant(): Variant {
    const sig = this.text(this.byte());
    return { sig, value: this.read(sig) };
  }

  private array(element: string): unknown[] {
    const length = this.uint32();
    this.align(alignOf(element));
    const stop = this.at + length;
    const items: unknown[] = [];
    while (this.at < stop) items.push(this.read(element));
    return items;
  }
}
