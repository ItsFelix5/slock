import { split } from "./signature";

export type Member = {
  in: string;
  out: string;
  run(args: unknown[]): unknown[] | Promise<unknown[]>;
};
export type Property = { sig: string; get(): unknown };
export type Interface = {
  name: string;
  methods: Record<string, Member>;
  properties: Record<string, Property>;
  signals: Record<string, string>;
};

const args = (sig: string, direction: string) =>
  split(sig)
    .map((type) => `<arg type="${type}" direction="${direction}"/>`)
    .join("");

function describe(iface: Interface): string {
  const methods = Object.entries(iface.methods).map(
    ([name, m]) => `<method name="${name}">${args(m.in, "in")}${args(m.out, "out")}</method>`,
  );
  const properties = Object.entries(iface.properties).map(
    ([name, p]) => `<property name="${name}" type="${p.sig}" access="read"/>`,
  );
  const signals = Object.entries(iface.signals).map(
    ([name, sig]) => `<signal name="${name}">${args(sig, "out")}</signal>`,
  );
  return `<interface name="${iface.name}">${[...methods, ...properties, ...signals].join("")}</interface>`;
}

export const introspect = (interfaces: Interface[]) =>
  `<node>${interfaces.map(describe).join("")}</node>`;
