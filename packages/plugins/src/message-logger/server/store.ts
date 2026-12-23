import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Env } from "@slock/core";
import { isBroadcastReply, parseTs } from "@slock/slack";
import type { ChannelId, RawMessage, Ts } from "@slock/types";

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const FIRST_TS = parseTs("0");
const LAST_TS = parseTs("9999999999.999999");

export type TsRange = { min?: Ts; max?: Ts };

type MessageRow = { message: string };
type BlobRow = { type: string; bytes: Uint8Array<ArrayBuffer> };

export type LogStore = ReturnType<typeof createLogStore>;

export function createLogStore(file: string, env: Env) {
  mkdirSync(dirname(file), { recursive: true });
  const db = new Database(file, { strict: true });
  db.run("pragma journal_mode = wal");
  db.run(`create table if not exists deleted (
    workspace text not null,
    channel text not null,
    ts text not null,
    thread_ts text,
    top_level integer not null,
    deleted_at integer not null,
    message text not null,
    primary key (workspace, channel, ts)
  )`);
  db.run("drop table if exists blobs");
  db.run(`create table if not exists kept_files (
    owner text not null,
    url text not null,
    type text not null,
    bytes blob not null,
    stored_at integer not null,
    primary key (owner, url)
  )`);

  const insertMessage = db.prepare(
    "insert or ignore into deleted values ($workspace, $channel, $ts, $threadTs, $topLevel, $now, $message)",
  );
  const insertBlob = db.prepare(
    "insert or replace into kept_files values ($owner, $url, $type, $bytes, $now)",
  );
  const selectBlob = db.prepare<BlobRow, { owner: string; url: string }>(
    "select type, bytes from kept_files where owner = $owner and url = $url",
  );
  const hasBlob = db.prepare("select 1 from kept_files where owner = $owner and url = $url");
  const selectChannel = db.prepare<MessageRow, Record<string, string>>(
    `select message from deleted
     where workspace = $workspace and channel = $channel and top_level = 1
       and ts >= $min and ts <= $max
     order by ts`,
  );
  const selectThread = db.prepare<MessageRow, Record<string, string>>(
    `select message from deleted
     where workspace = $workspace and channel = $channel and (thread_ts = $threadTs or ts = $threadTs)
       and ts >= $min and ts <= $max
     order by ts`,
  );
  const selectReplies = db.prepare<MessageRow & { thread_ts: string }, Record<string, string>>(
    `select thread_ts, message from deleted
     where workspace = $workspace and channel = $channel and ts <> thread_ts
       and thread_ts in (select value from json_each($roots))
     order by ts`,
  );
  const deleteOldMessages = db.prepare("delete from deleted where deleted_at < $cutoff");
  const deleteOldBlobs = db.prepare("delete from kept_files where stored_at < $cutoff");

  const parse = (rows: MessageRow[]): RawMessage[] => rows.map((row) => JSON.parse(row.message));
  const bounds = ({ min, max }: TsRange) => ({ max: max ?? LAST_TS, min: min ?? FIRST_TS });

  return {
    blob: (owner: string, url: string) => selectBlob.get({ owner, url }),
    hasBlob: (owner: string, url: string) => hasBlob.get({ owner, url }) !== null,
    channelMessages: (workspace: string, channel: ChannelId, range: TsRange) =>
      parse(selectChannel.all({ channel, workspace, ...bounds(range) })),
    close: () => db.close(),
    purge() {
      const cutoff = env.now() - RETENTION_MS;
      deleteOldMessages.run({ cutoff });
      deleteOldBlobs.run({ cutoff });
    },
    repliesByRoot(workspace: string, channel: ChannelId, roots: string[]) {
      const byRoot = new Map<string, RawMessage[]>();
      const rows = selectReplies.all({ channel, roots: JSON.stringify(roots), workspace });
      for (const { message, thread_ts } of rows)
        byRoot.set(thread_ts, [...(byRoot.get(thread_ts) ?? []), JSON.parse(message)]);
      return byRoot;
    },
    saveBlob: (owner: string, url: string, type: string, bytes: Uint8Array) =>
      insertBlob.run({ bytes, now: env.now(), owner, type, url }),
    saveMessage(workspace: string, channel: ChannelId, message: RawMessage) {
      const threadTs = message.thread_ts;
      const topLevel = !threadTs || threadTs === message.ts || isBroadcastReply(message);
      const { changes } = insertMessage.run({
        channel,
        message: JSON.stringify({ ...message, deleted: true }),
        now: env.now(),
        threadTs: threadTs ?? null,
        topLevel: topLevel ? 1 : 0,
        ts: message.ts,
        workspace,
      });
      return changes > 0;
    },
    threadMessages: (workspace: string, channel: ChannelId, threadTs: Ts, range: TsRange) =>
      parse(
        selectThread.all({
          channel,
          threadTs,
          workspace,
          ...bounds(range),
        }),
      ),
  };
}
