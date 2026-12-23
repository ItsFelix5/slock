import { service } from "@slock/core/solid";
import { mapFile, replyError } from "@slock/slack";
import type { FileUploadInput, RawFile, SlackFile } from "@slock/types";

const env = service("env");

export function uploadReserved(
  file: File,
  uploadUrl: string,
  onProgress?: (fraction: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `/api/files/upload?url=${encodeURIComponent(uploadUrl)}&filename=${encodeURIComponent(file.name)}`,
    );
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Failed to upload ${file.name}.`));
    };
    xhr.onerror = () => reject(new Error(`Failed to upload ${file.name}.`));
    xhr.send(file);
  });
}

export type UploadedFile = { id: string; title: string };

export async function uploadBytes(
  { file, title }: FileUploadInput,
  onProgress?: (fraction: number) => void,
): Promise<UploadedFile> {
  const reserve = await env.fetch("/api/files/reserve", {
    body: JSON.stringify({ filename: file.name, length: String(file.size) }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  const reservation = await reserve.json();
  if (!(reserve.ok && reservation.file_id && reservation.upload_url)) {
    throw replyError(reservation, "File reservation failed");
  }
  await uploadReserved(file, reservation.upload_url, onProgress);
  return { id: reservation.file_id, title: title?.trim() || file.name };
}

export async function completeUploads(uploaded: UploadedFile[]): Promise<SlackFile[]> {
  const completeRes = await env.fetch("/api/files/complete", {
    body: JSON.stringify({ files: JSON.stringify(uploaded) }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  const complete = await completeRes.json();
  if (!completeRes.ok) throw replyError(complete, "files.completeUploadExternal failed");
  const files: RawFile[] = complete.files ?? [];
  return files.map(mapFile);
}

export async function uploadFilesForEdit(
  files: FileUploadInput[],
  onProgress?: (fileIndex: number, fraction: number) => void,
): Promise<SlackFile[]> {
  const uploaded: UploadedFile[] = [];
  for (const [i, input] of files.entries()) {
    uploaded.push(await uploadBytes(input, (fraction) => onProgress?.(i, fraction)));
  }
  return uploaded.length ? completeUploads(uploaded) : [];
}
