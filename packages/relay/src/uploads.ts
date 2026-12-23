import { callBot } from "./slack";

const EXPIRES_MS = 15 * 60_000;

export type FileRequest = { filename: string; length: number };

type Upload = { file_id: string; title: string; upload_url: string };

type Held = { owner: string; uploads: Promise<Upload[] | string> };

const held = new Map<string, Held>();

export async function reserveUploads(team: string, files: FileRequest[]) {
  const uploads: Upload[] = [];
  for (const { filename, length } of files) {
    const reply = await callBot<Omit<Upload, "title">>(team, "files.getUploadURLExternal", {
      filename,
      length: String(length),
    });
    if (!reply.ok) return reply.error;
    uploads.push({ file_id: reply.file_id, title: filename, upload_url: reply.upload_url });
  }
  return uploads;
}

export function holdUploads(id: string, owner: string, uploads: Held["uploads"]) {
  held.set(id, { owner, uploads });
  setTimeout(() => held.delete(id), EXPIRES_MS).unref();
}

export const heldUploads = (id: string) => held.get(id)?.uploads;

export async function completeUploads(team: string, id: string, owner: string) {
  const claimed = held.get(id);
  if (claimed?.owner !== owner) return "upload_expired";
  held.delete(id);
  const uploads = await claimed.uploads;
  if (typeof uploads === "string") return uploads;
  const completed = await callBot<{ files: { permalink: string }[] }>(
    team,
    "files.completeUploadExternal",
    { files: JSON.stringify(uploads.map(({ file_id: id, title }) => ({ id, title }))) },
  );
  return completed.ok ? completed.files : completed.error;
}
