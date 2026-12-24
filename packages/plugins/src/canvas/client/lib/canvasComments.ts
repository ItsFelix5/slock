import { service } from "@slock/core/solid";
import { defineMutation, definePagedQuery } from "@slock/plugins/query/client/api";
import { isReactionSettled, toggleReaction } from "@slock/plugins/slack/client/api";
import { hostedChannelId, hostedFileId, withReaction } from "@slock/slack";
import type { CanvasCommentThread, ChannelId, FileId, Ts, UserId } from "@slock/types";
import { createSignal } from "solid-js";
import { isThreadAnnotation } from "../../protocol/api";
import {
  type CommentStream,
  fetchCanvasComments,
  openCanvasComment,
  resolveCanvasComment,
  syncCanvasComment,
} from "./canvasRequests";

const feedback = service("feedback");
const messageLinks = service("message-links");
const usersStore = service("users");

interface StreamKey {
  fileId: FileId;
  stream: CommentStream;
}

const canvasComments = definePagedQuery<StreamKey, CanvasCommentThread>({
  itemKey: (thread) => thread.ts,
  load: ({ fileId, stream }, cursor, { signal }) =>
    fetchCanvasComments(fileId, stream, cursor, signal),
  name: "canvasComments",
});

const openStream = (fileId: FileId): StreamKey => ({ fileId, stream: "latest_reply" });
const resolvedStream = (fileId: FileId): StreamKey => ({ fileId, stream: "archived" });
const bothStreams = (fileId: FileId) => [openStream(fileId), resolvedStream(fileId)];
const invalidateStreams = (fileId: FileId) =>
  canvasComments.invalidateWhere((key) => key.fileId === fileId);

type Threads = { items: CanvasCommentThread[] };

function mapThreads<T extends Threads>(
  paged: T,
  change: (threads: CanvasCommentThread[]) => CanvasCommentThread[],
): T {
  return { ...paged, items: change(paged.items) };
}

type ThreadTarget = Pick<CanvasCommentThread, "reactions" | "ts">;

interface ThreadWrite {
  fileId: FileId;
  ts: Ts;
}

const reaction = defineMutation<ThreadWrite & { name: string; reacted: boolean; userId: UserId }>({
  key: ({ fileId, name, ts }) => `${fileId}:${ts}:${name}`,
  mode: "single",
  onError: (error, { fileId }) => feedback.caught(fileId, error, "Couldn't update the reaction"),
  onSuccess: (_, { fileId }) => invalidateStreams(fileId),
  optimistic: ({ fileId, name, reacted, ts, userId }, transaction) => {
    for (const key of bothStreams(fileId))
      transaction.apply(canvasComments, key, (paged) =>
        mapThreads(paged, (threads) =>
          threads.map((thread) =>
            thread.ts === ts
              ? { ...thread, reactions: withReaction(thread.reactions, name, userId, reacted) }
              : thread,
          ),
        ),
      );
  },
  run: async ({ fileId, name, reacted, ts }) => {
    await toggleReaction(hostedChannelId(fileId), ts, name, !reacted);
  },
  settles: isReactionSettled,
});

const resolutionKey = ({ fileId, ts }: ThreadWrite) => `${fileId}:${ts}`;

const resolution = defineMutation<ThreadWrite & { resolved: boolean }>({
  key: resolutionKey,
  mode: "single",
  onError: (error, { resolved }) =>
    feedback.caught(
      "navigation",
      error,
      resolved ? "Couldn't resolve the comment" : "Couldn't reopen the comment",
    ),
  onSuccess: (_, { fileId }) => invalidateStreams(fileId),
  optimistic: ({ fileId, resolved, ts }, transaction) => {
    const from = resolved ? openStream(fileId) : resolvedStream(fileId);
    const to = resolved ? resolvedStream(fileId) : openStream(fileId);
    const moved = canvasComments.read(from)?.items.find((thread) => thread.ts === ts);
    transaction.apply(canvasComments, from, (paged) =>
      mapThreads(paged, (threads) => threads.filter((thread) => thread.ts !== ts)),
    );
    if (moved)
      transaction.apply(canvasComments, to, (paged) =>
        mapThreads(paged, (threads) => [{ ...moved, archived: resolved }, ...threads]),
      );
  },
  run: ({ fileId, resolved, ts }) => resolveCanvasComment(fileId, ts, resolved),
});

const creation = defineMutation<{
  annotationId: string;
  failure: string;
  fileId: FileId;
  use: (thread: ThreadTarget) => void;
}>({
  key: ({ annotationId, fileId }) => `${fileId}:${annotationId}`,
  mode: "single",
  onError: (error, { failure, fileId }) => feedback.caught(fileId, error, failure),
  run: async ({ annotationId, fileId, use }) => {
    const ts = await openCanvasComment(fileId, annotationId);
    use({ reactions: [], ts });
    invalidateStreams(fileId);
  },
});

const findThread = (key: StreamKey, ts: Ts) =>
  canvasComments.peek(key)?.items.find((thread) => thread.ts === ts);

export const peekCommentThread = (fileId: FileId, ts: Ts) =>
  findThread(openStream(fileId), ts) ?? findThread(resolvedStream(fileId), ts);

export const setCommentResolved = (fileId: FileId, ts: Ts, resolved: boolean) =>
  void resolution.run({ fileId, resolved, ts });

export const commentResolving = (fileId: FileId, ts: Ts) =>
  resolution.pending(resolutionKey({ fileId, ts }));

// Slack only refreshes a thread's canvas state when the client asks after replying.
export function noteCommentActivity(channelId: ChannelId, myReplyTo?: Ts) {
  const fileId = hostedFileId(channelId);
  if (!canvasComments.read(openStream(fileId))) return;
  if (myReplyTo)
    syncCanvasComment(fileId, myReplyTo).catch((error: unknown) =>
      feedback.caught(myReplyTo, error, "Couldn't sync the comment"),
    );
  invalidateStreams(fileId);
}

const isStarted = (thread: CanvasCommentThread) =>
  thread.replyCount > 0 || thread.reactions.length > 0;

function streamView(key: () => StreamKey) {
  const query = canvasComments.state(key);
  return {
    hasMore: () => query().data?.next !== undefined,
    loadingMore: () => canvasComments.loadingMore(key()),
    more: () => {
      void canvasComments.more(key());
    },
    status: () => query().status,
    threads: () => (query().data?.items ?? []).filter(isStarted),
  };
}

export type CanvasCommentsController = ReturnType<typeof createCanvasComments>;

export function createCanvasComments(fileId: () => FileId) {
  const open = streamView(() => openStream(fileId()));
  const [created, setCreated] = createSignal<string[]>([]);

  const threadFor = (annotationId: string) =>
    open.threads().find((thread) => isThreadAnnotation(annotationId, thread.threadId));

  const markedIds = () => [...open.threads().map((thread) => thread.threadId), ...created()];

  const openThread = (thread: ThreadTarget, compose?: boolean) =>
    messageLinks.openThread(hostedChannelId(fileId()), thread.ts, undefined, { compose });

  function react(id: FileId, thread: ThreadTarget, name: string) {
    const userId = usersStore.currentUserId();
    if (!userId) return;
    const mine = thread.reactions.find((entry) => entry.name === name)?.users.includes(userId);
    void reaction.run({ fileId: id, name, reacted: !mine, ts: thread.ts, userId });
  }

  function withThread(annotationId: string, failure: string, use: (thread: ThreadTarget) => void) {
    const known = threadFor(annotationId);
    if (known) return use(known);
    setCreated((ids) => (ids.includes(annotationId) ? ids : [...ids, annotationId]));
    void creation.run({ annotationId, failure, fileId: fileId(), use });
  }

  return {
    ...open,
    createResolved: () => streamView(() => resolvedStream(fileId())),
    markedIds,
    openAnnotation: (annotationId: string, compose?: boolean) =>
      withThread(annotationId, "Couldn't open the comment", (thread) =>
        openThread(thread, compose),
      ),
    openThread,
    reactToAnnotation(annotationId: string, name: string) {
      const id = fileId();
      withThread(annotationId, "Couldn't add the reaction", (thread) => react(id, thread, name));
    },
    reactToThread: (thread: ThreadTarget, name: string) => react(fileId(), thread, name),
    resolve: (thread: ThreadTarget, resolved: boolean) =>
      setCommentResolved(fileId(), thread.ts, resolved),
    resolving: (thread: ThreadTarget) => commentResolving(fileId(), thread.ts),
  };
}
