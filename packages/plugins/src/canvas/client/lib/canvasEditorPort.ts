import type Quill from "@slock/ui/editor/quill";
import { Delta, type Op } from "@slock/ui/editor/quill";
import { withoutHistory } from "../views/canvasBlots/embedHistory";
import { focusAt, liveOps } from "../views/canvasBlots/embedOwner";
import { applyIdFixes } from "./canvasEditorSetup";
import type { IdFix } from "./canvasLineIds";

export interface CanvasEditorPort {
  apply(ops: Op[], title: string): void;
  applyFixes(fixes: IdFix[]): void;
  focusedBlock(): string | null;
  getOps(): Op[] | undefined;
  getTitle(): string;
  isBusy(): boolean;
}

interface Caret {
  contents: Delta;
  index: number;
  length: number;
  quill: Quill;
  scope: string;
}

const NESTED_SURFACE = ".canvas-surface.nested";
const CARET_ATTEMPTS = 20;

export function detachedEditor(ops: Op[], title: string): CanvasEditorPort {
  const held = { ops, title };
  return {
    apply(next, nextTitle) {
      held.ops = next;
      held.title = nextTitle;
    },
    applyFixes: () => undefined,
    focusedBlock: () => null,
    getOps: () => held.ops,
    getTitle: () => held.title,
    isBusy: () => false,
  };
}

function caretIn(quill: Quill): Caret | undefined {
  const range = quill.getSelection();
  const scope = quill.root.closest<HTMLElement>(".canvas-surface")?.dataset.scope;
  if (!(range && scope !== undefined)) return;
  return { ...range, contents: quill.getContents(), quill, scope };
}

// Changing a table or columns block mounts new editors for it, so the caret moves into them.
function restoreCaret(caret: Caret, find: (scope: string) => Quill | undefined, attempt = 0) {
  if (caret.quill.root.isConnected) {
    caret.quill.setSelection(caret.index, caret.length, "silent");
    return;
  }
  const found = find(caret.scope);
  if (found) {
    focusAt(found, caret.contents.diff(found.getContents()).transformPosition(caret.index));
    return;
  }
  const retry = () => restoreCaret(caret, find, attempt + 1);
  if (attempt === 0) queueMicrotask(retry);
  else if (attempt < CARET_ATTEMPTS) requestAnimationFrame(retry);
}

export function createEditorPort(options: {
  active(): Quill | undefined;
  find(scope: string): Quill | undefined;
  onApply(): void;
  root(): Quill | undefined;
  title(): string;
  writeTitle(title: string): void;
}): CanvasEditorPort {
  function replace(root: Quill, ops: Op[]) {
    const change = new Delta(root.getContents().ops).diff(new Delta(ops));
    const active = options.active();
    const caret = active !== root && active?.hasFocus() ? caretIn(active) : undefined;
    withoutHistory(root, () => root.updateContents(change, "silent"));
    root.history.transform(change);
    if (caret) restoreCaret(caret, options.find);
  }

  return {
    apply(ops, title) {
      const root = options.root();
      if (root) replace(root, ops);
      options.writeTitle(title);
      options.onApply();
    },
    applyFixes: (fixes) => applyIdFixes(options.find, fixes),
    focusedBlock() {
      const nested = document.activeElement?.closest(NESTED_SURFACE);
      const blocks = [...(options.root()?.root.children ?? [])];
      const block = nested && blocks.find((child) => child.contains(nested));
      return block?.getAttribute("data-sid") ?? null;
    },
    getOps: () => liveOps(options.root()),
    getTitle: options.title,
    isBusy: () => options.root()?.composition.isComposing ?? true,
  };
}
