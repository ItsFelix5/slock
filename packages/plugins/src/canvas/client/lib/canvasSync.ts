import type { TimerHandle } from "@slock/core";
import { service } from "@slock/core/solid";
import type { CanvasControl, CanvasEdit, CanvasNode } from "@slock/types";
import type { Op } from "@slock/ui/editor/quill";
import type { CanvasEmbed } from "../../protocol/api";
import { newSectionId, sameNode } from "../../protocol/api";
import { canvasTitle, canvasToOps } from "./canvasDelta";
import { type CanvasSnapshot, diffSnapshots } from "./canvasDiff";
import { type CanvasEditorPort, detachedEditor } from "./canvasEditorPort";
import type { CanvasNames } from "./canvasEmbeds";
import { embedKey } from "./canvasEmbeds";
import { opsToLines } from "./canvasLines";
import { blockChanged, mergeCanvasOps } from "./canvasMerge";
import { buildPool, controlKey } from "./canvasPool";
import type { LoadedCanvas } from "./canvasRequests";
import { saveFailure } from "./canvasSaveError";
import { createSeenNodes } from "./canvasSeen";

type CanvasSaveStatus = "dirty" | "error" | "saved" | "saving";

interface CanvasSyncOptions {
  editor: CanvasEditorPort;
  embeds: Map<string, CanvasEmbed>;
  initialNodes: CanvasNode[];
  initialOps: Op[];
  initialTitle: string;
  names: CanvasNames;
  onError(error: unknown): void;
  refresh(): Promise<LoadedCanvas | undefined>;
  send(edit: CanvasEdit): Promise<void>;
  shardChars: string;
}

const env = service("env");

const SAVE_DELAY_MS = 700;
const RETRY_BASE_MS = 1500;
const RETRY_MAX_MS = 30_000;
const CONFLICT_ATTEMPTS = 2;

function isBlank([first, second]: Op[]): boolean {
  return first?.insert === "\n" && !first.attributes && !second;
}

export function createCanvasSync(options: CanvasSyncOptions) {
  let { editor } = options;
  let status: CanvasSaveStatus = "saved";
  const controlKeys = new Map<string, string>();
  const retired = new Set<string>();
  const seen = createSeenNodes(options.initialNodes);
  const newId = () => newSectionId(options.shardChars);

  function learn(embeds: Map<string, CanvasEmbed>) {
    for (const [id, embed] of embeds) controlKeys.set(id, embedKey(embed, id));
  }

  learn(options.embeds);
  let baseline: CanvasSnapshot = { entries: [], title: options.initialTitle };
  baseline.entries = parse(options.initialOps, options.initialNodes, retired).entries;
  let baselineOps = options.initialOps;
  let attempt: { ops: Op[]; snapshot: CanvasSnapshot } | null = null;
  let received: LoadedCanvas["doc"] = null;
  let savedAt = 0;
  let timer: TimerHandle | undefined;
  let inflight: Promise<void> | null = null;
  let changedWhileSaving = false;
  let attempts = 0;
  let detached = false;

  const guardUnload = (event: BeforeUnloadEvent) => {
    if (status !== "saved") event.preventDefault();
  };
  window.addEventListener("beforeunload", guardUnload);

  function schedule(delay: number) {
    env.clearTimeout(timer);
    timer = env.setTimeout(() => {
      timer = undefined;
      void run();
    }, delay);
  }

  function parse(ops: Op[], pooled: CanvasNode[], dropped: ReadonlySet<string>) {
    const controls: CanvasControl[] = [];
    const baselineLines = new Map(
      baseline.entries.flatMap((entry) =>
        "html" in entry.node ? [[entry.id, entry.node.html] as const] : [],
      ),
    );
    const parsed = opsToLines(ops, {
      baselineHtml: (id) => baselineLines.get(id),
      controls,
      names: options.names,
      newId,
      pool: buildPool(pooled, controlKeys),
      recorded: new Set(controlKeys.keys()),
      retired: dropped,
    });
    return { controls, ...parsed };
  }

  // An editor that never finished loading holds nothing, which must not read as everything deleted.
  const editorOps = () => editor.getOps() ?? baselineOps;

  function snapshot() {
    const pooled = baseline.entries.map((entry) => entry.node);
    // An editor always holds one line, which an empty canvas must not gain just by being opened.
    const untouched = pooled.length === 0 && isBlank(editorOps());
    const { controls, entries, fixes } = parse(untouched ? [] : editorOps(), pooled, retired);
    if (fixes.length > 0) editor.applyFixes(fixes);
    return { controls, next: { entries, title: editor.getTitle() }, ops: editorOps() };
  }

  // What the editor cannot hold faithfully is not the user's change, so it is never written back.
  function adopt(asked: Op[]) {
    const pooled = baseline.entries.map((entry) => entry.node);
    const wanted = new Map(
      parse(asked, pooled, new Set()).entries.map((entry) => [entry.id, entry.node]),
    );
    const held = new Map(snapshot().next.entries.map((entry) => [entry.id, entry]));
    baseline = {
      ...baseline,
      entries: baseline.entries.flatMap((entry) => {
        const want = wanted.get(entry.id);
        if (!want) return [entry];
        const got = held.get(entry.id);
        if (!got) return [];
        return sameNode(want, got.node) ? [entry] : [got];
      }),
    };
  }

  async function save() {
    const { controls, next, ops } = snapshot();
    const diff = diffSnapshots(baseline, next, controls);
    if (diff) {
      const edit = { ...diff, base: seen.baseFor(diff) };
      try {
        await options.send(edit);
      } catch (error) {
        if (saveFailure(error).unknownOutcome) {
          attempt = { ops, snapshot: next };
          seen.attempted(edit);
        }
        throw error;
      }
      savedAt = env.now();
      received = null;
      attempt = null;
      seen.saved(edit);
      for (const control of edit.controls) controlKeys.set(control.id, controlKey(control));
    }
    const nextIds = new Set(next.entries.map((entry) => entry.id));
    for (const entry of baseline.entries) if (!nextIds.has(entry.id)) retired.add(entry.id);
    baseline = next;
    baselineOps = ops;
  }

  // A conflict forces the merge even into the block being typed in, since saving must wait for it.
  function merge(latest: LoadedCanvas | undefined, force = false): boolean {
    const doc = latest?.doc;
    if (!doc || doc === received || latest.fetchedAt < savedAt) return true;
    if (editor.isBusy()) return false;
    learn(doc.embeds);
    const remoteOps = canvasToOps(doc, options.names);
    const remote = {
      entries: parse(remoteOps, doc.nodes, new Set()).entries,
      title: canvasTitle(doc, options.names),
    };
    if (attempt && !diffSnapshots(attempt.snapshot, remote, [])) {
      baseline = attempt.snapshot;
      baselineOps = attempt.ops;
      attempt = null;
    }
    if (diffSnapshots(baseline, remote, [])) {
      const block = editor.focusedBlock();
      if (!force && block && blockChanged(baseline.entries, remote.entries, block)) return false;
      const mine = snapshot();
      const ops = mergeCanvasOps(
        {
          base: { entries: baseline.entries, ops: baselineOps },
          local: { entries: mine.next.entries, ops: mine.ops },
          remote: { entries: remote.entries, ops: remoteOps },
        },
        newId,
      );
      const title = mine.next.title === baseline.title ? remote.title : mine.next.title;
      const present = new Set(remote.entries.map((entry) => entry.id));
      for (const { id } of baseline.entries) if (!present.has(id)) retired.add(id);
      for (const id of present) retired.delete(id);
      baseline = remote;
      baselineOps = remoteOps;
      editor.apply(ops, title);
      adopt(ops);
      if (diffSnapshots(baseline, snapshot().next, [])) markDirty();
    }
    received = doc;
    seen.accept(doc.nodes);
    return true;
  }

  async function fail(error: unknown) {
    const { conflict, permanent } = saveFailure(error);
    attempts += 1;
    const again = conflict && attempts <= CONFLICT_ATTEMPTS;
    if (!again) options.onError(error);
    const changed = changedWhileSaving;
    if (conflict) merge(await options.refresh(), true);
    status = "error";
    changedWhileSaving = false;
    if (again) schedule(0);
    else if (changed || !permanent)
      schedule(Math.min(RETRY_BASE_MS * 2 ** (attempts - 1), RETRY_MAX_MS));
  }

  function release() {
    if (detached && !inflight && timer === undefined)
      window.removeEventListener("beforeunload", guardUnload);
  }

  function run(): Promise<void> {
    if (inflight) {
      changedWhileSaving = true;
      return inflight;
    }
    env.clearTimeout(timer);
    timer = undefined;
    status = "saving";
    inflight = save()
      .then(() => {
        attempts = 0;
        status = changedWhileSaving ? "dirty" : "saved";
      }, fail)
      .finally(() => {
        inflight = null;
        const again = changedWhileSaving;
        changedWhileSaving = false;
        if (again) schedule(0);
        release();
      });
    return inflight;
  }

  function markDirty() {
    if (inflight) {
      changedWhileSaving = true;
      return;
    }
    status = "dirty";
    schedule(SAVE_DELAY_MS);
  }

  async function flush() {
    const saving = inflight;
    if (saving) await saving;
    if (inflight) return inflight;
    if (status === "dirty" || (!saving && status === "error")) await run();
  }

  return {
    adoptLoaded: () => adopt(options.initialOps),
    async detach() {
      detached = true;
      if (status !== "saved") {
        const { next, ops } = snapshot();
        editor = detachedEditor(ops, next.title);
      }
      await flush();
      release();
    },
    flush,
    hasAnnotation: (id: string) => controlKeys.has(id),
    isPending: () => status !== "saved",
    markDirty,
    receive: (latest: LoadedCanvas | undefined) => !!inflight || merge(latest),
    status: () => status,
  };
}
