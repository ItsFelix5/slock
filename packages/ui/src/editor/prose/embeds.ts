import { untrack } from "solid-js";

export interface EmbedSpec {
  read(node: HTMLElement): unknown;
  render(value: unknown): HTMLElement;
}

const specs = new Map<string, EmbedSpec>();

export function registerEmbed<T>(
  kind: string,
  parse: (value: unknown) => T | undefined,
  render: (value: T) => HTMLElement,
) {
  specs.set(kind, {
    read: (node) => parse(node.dataset),
    render: (value) => {
      const parsed = parse(value);
      return parsed === undefined ? document.createElement("span") : untrack(() => render(parsed));
    },
  });
}

export function embedSpec(kind: string): EmbedSpec {
  const spec = specs.get(kind);
  if (!spec) throw new Error(`No embed registered for ${kind}`);
  return spec;
}

registerEmbed(
  "divider",
  () => true,
  () => document.createElement("hr"),
);
registerEmbed(
  "columnBreak",
  () => true,
  () => document.createElement("column-break"),
);
