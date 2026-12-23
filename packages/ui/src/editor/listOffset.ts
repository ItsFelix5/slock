import type Keyboard from "quill/modules/keyboard";
import type { Context } from "quill/modules/keyboard";
import Quill, { Parchment, type Range } from "./quill";

const LIST_PREFIX = /^\s*?(\d+\.|-|\*)$/;
const CHECKLIST_PREFIX = /^\s*?(\d+\.|-|\*|\[ ?\]|\[x\])$/;

class ListOffsetAttributor extends Parchment.StyleAttributor {
  override add(node: HTMLElement, value: string | number) {
    node.style.setProperty(this.keyName, String(value));
    return true;
  }

  override remove(node: HTMLElement) {
    node.style.removeProperty(this.keyName);
    if (!node.getAttribute("style")) node.removeAttribute("style");
  }

  override value(node: HTMLElement) {
    return node.style.getPropertyValue(this.keyName).trim();
  }
}

Quill.register(
  new ListOffsetAttributor("listOffset", "--list-offset", {
    scope: Parchment.Scope.BLOCK,
  }),
);

function listValue(marker: string) {
  if (marker === "[x]") return "checked";
  if (marker.startsWith("[")) return "unchecked";
  return marker.endsWith(".") ? "ordered" : "bullet";
}

export const listAutofillBinding = (checklists: boolean, offsets: boolean) => ({
  key: " ",
  collapsed: true,
  format: { "code-block": false, table: false },
  prefix: checklists ? CHECKLIST_PREFIX : LIST_PREFIX,
  handler(this: Keyboard, range: Range, context: Context) {
    const [, offset] = this.quill.getLine(range.index);
    if (offset > context.prefix.length) return true;
    const lineStart = range.index - offset;
    const marker = context.prefix.trim();
    const start = Number.parseInt(marker, 10);
    if (start > 1 && !offsets) return true;
    this.quill.deleteText(lineStart, context.prefix.length, "user");
    this.quill.formatLine(lineStart, 1, "list", listValue(marker), "user");
    if (marker.endsWith(".") && start > 1)
      this.quill.formatLine(lineStart, 1, "listOffset", start - 1, "user");
    return false;
  },
});

const MAX_INDENT = 8;

export const listIndentBindings = () => ({
  indent: {
    key: "Tab",
    format: ["list"],
    handler(this: Keyboard, _range: Range, context: Context) {
      if (Number(context.format.indent ?? 0) < MAX_INDENT)
        this.quill.format("indent", "+1", "user");
      return false;
    },
  },
  outdent: {
    key: "Tab",
    shiftKey: true,
    format: ["list"],
    handler(this: Keyboard, _range: Range, context: Context) {
      if (!context.format.indent) return true;
      this.quill.format("indent", "-1", "user");
      return false;
    },
  },
});

export function wireListOffsetCleanup(quill: Quill) {
  quill.on("text-change", (_delta, _old, source) => {
    if (source !== "user") return;
    let previous: Record<string, unknown> = {};
    for (const line of quill.getLines()) {
      // Block embeds return undefined here, whatever the types say.
      const formats = line.formats() ?? {};
      const continuesList =
        formats.list === previous.list &&
        formats.indent === previous.indent &&
        formats.blockquote === previous.blockquote;
      if (formats.listOffset && (formats.list !== "ordered" || continuesList))
        quill.formatLine(quill.getIndex(line), 1, "listOffset", false, "api");
      previous = formats;
    }
  });
}
