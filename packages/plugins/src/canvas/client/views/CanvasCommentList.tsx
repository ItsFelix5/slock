import type { CanvasAccess, CanvasCommentThread, FileId } from "@slock/types";
import { Button } from "@slock/ui";
import { For, Show } from "solid-js";
import { annotationQuote } from "../../protocol/api";
import type { CanvasCommentsController } from "../lib/canvasComments";
import type { CanvasDocModel } from "../lib/canvasDelta";
import CanvasCommentItem from "./CanvasCommentItem";
import CanvasSidePanel from "./CanvasSidePanel";
import "./CanvasCommentList.css";

export default function CanvasCommentList(props: {
  access: CanvasAccess;
  anchor: () => HTMLElement | undefined;
  comments: CanvasCommentsController;
  doc: CanvasDocModel;
  fileId: FileId;
  onClose: () => void;
  onReveal: (threadId: string) => void;
}) {
  const resolved = props.comments.createResolved();
  const sections = () => [
    { stream: props.comments, title: "Open" },
    { stream: resolved, title: "Resolved" },
  ];
  const empty = () => sections().every(({ stream }) => stream.threads().length === 0);

  const quoteOf = (threadId: string) =>
    annotationQuote(props.doc.nodes, props.doc.embeds, threadId);

  function open(thread: CanvasCommentThread) {
    props.onReveal(thread.threadId);
    props.comments.openThread(thread);
  }

  return (
    <CanvasSidePanel
      anchor={props.anchor}
      label="Comments"
      onClose={props.onClose}
      title="Comments"
    >
      <For each={sections()}>
        {(section) => (
          <Show when={section.stream.threads().length > 0}>
            <section>
              <h3 class="canvas-side-heading text-dim">{section.title}</h3>
              <ol class="canvas-side-list">
                <For each={section.stream.threads()} keyed={(thread) => thread.ts}>
                  {(thread) => (
                    <CanvasCommentItem
                      access={props.access}
                      comments={props.comments}
                      fileId={props.fileId}
                      onOpen={() => open(thread())}
                      quote={quoteOf(thread().threadId)}
                      thread={thread()}
                    />
                  )}
                </For>
              </ol>
              <Show when={section.stream.hasMore()}>
                <Button
                  class="busy"
                  disabled={section.stream.loadingMore()}
                  onClick={section.stream.more}
                  size="sm"
                >
                  Show more
                </Button>
              </Show>
            </section>
          </Show>
        )}
      </For>
      <Show when={empty()}>
        <div class="canvas-side-note text-dim" role="status">
          {props.comments.status() === "loading" ? "Loading…" : "No comments"}
        </div>
      </Show>
      <Show when={props.comments.status() === "error" || resolved.status() === "error"}>
        <div class="canvas-side-note text-dim" role="alert">
          Couldn't load the comments.
        </div>
      </Show>
    </CanvasSidePanel>
  );
}
