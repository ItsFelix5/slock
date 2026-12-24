import { type DateValue, dateValue } from "@slock/plugins/composer/client/api";
import type { ProseEditor } from "@slock/ui/editor/prose";

export interface DateTarget {
  index: number;
  value: DateValue;
}

export function dateAt(editor: ProseEditor, index: number): DateTarget | undefined {
  if (index < 0) return;
  const insert = editor.getOps(index, 1)[0]?.insert;
  const value = typeof insert === "object" ? dateValue(insert.date) : undefined;
  return value && { index, value };
}
