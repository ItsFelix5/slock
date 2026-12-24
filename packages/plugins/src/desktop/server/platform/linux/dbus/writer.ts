import { alignOf, isVariant, list, split } from "./signature";

export class Writer {
  bytes: number[] = [];

  align(n: number) {
    while (this.bytes.length % n) this.bytes.push(0);
  }

  private number(size: number, write: (view: DataView) => void) {
    this.align(size);
    const view = new DataView(new ArrayBuffer(size));
    write(view);
    for (const byte of new Uint8Array(view.buffer)) this.bytes.push(byte);
  }

  private text(value: string, lengthBytes: 1 | 4) {
    const data = new TextEncoder().encode(value);
    if (lengthBytes === 1) this.bytes.push(data.length);
    else this.number(4, (v) => v.setUint32(0, data.length, true));
    for (const byte of data) this.bytes.push(byte);
    this.bytes.push(0);
  }

  write(sig: string, value: unknown) {
    const [c] = sig;
    if (c === "y") this.bytes.push(Number(value));
    else if (c === "b") this.number(4, (v) => v.setUint32(0, value ? 1 : 0, true));
    else if (c === "n") this.number(2, (v) => v.setInt16(0, Number(value), true));
    else if (c === "q") this.number(2, (v) => v.setUint16(0, Number(value), true));
    else if (c === "i") this.number(4, (v) => v.setInt32(0, Number(value), true));
    else if (c === "u") this.number(4, (v) => v.setUint32(0, Number(value), true));
    else if (c === "x") this.number(8, (v) => v.setBigInt64(0, BigInt(Number(value)), true));
    else if (c === "t") this.number(8, (v) => v.setBigUint64(0, BigInt(Number(value)), true));
    else if (c === "d") this.number(8, (v) => v.setFloat64(0, Number(value), true));
    else if (c === "s" || c === "o") this.text(String(value), 4);
    else if (c === "g") this.text(String(value), 1);
    else if (c === "v") this.variant(value);
    else if (c === "a") this.array(sig.slice(1), list(value));
    else if (c === "(" || c === "{") this.struct(sig.slice(1, -1), list(value));
    else throw new Error(`dbus: cannot write ${sig}`);
  }

  private variant(value: unknown) {
    if (!isVariant(value)) throw new Error("dbus: expected a variant");
    this.text(value.sig, 1);
    this.write(value.sig, value.value);
  }

  private struct(sig: string, values: unknown[]) {
    this.align(8);
    for (const [index, part] of split(sig).entries()) this.write(part, values[index]);
  }

  private array(element: string, items: unknown[]) {
    this.align(4);
    const lengthAt = this.bytes.length;
    this.bytes.push(0, 0, 0, 0);
    this.align(alignOf(element));
    const start = this.bytes.length;
    for (const item of items) this.write(element, item);
    const view = new DataView(new ArrayBuffer(4));
    view.setUint32(0, this.bytes.length - start, true);
    this.bytes.splice(lengthAt, 4, ...new Uint8Array(view.buffer));
  }
}
