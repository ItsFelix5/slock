import { service } from "@slock/core/solid";
import type { Gif } from "./store";

const env = service("env");

const TENOR_KEY = "3Z0688EVWYKH";
const TENOR_URL = "https://g.tenor.com/v1";
const LIMIT = 30;

type TenorMedia = { url: string; dims: [number, number] };

type TenorResponse = {
  results: { itemurl: string; media: { gif: TenorMedia; tinygif: TenorMedia }[] }[];
};

async function fetchTenor(
  path: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<Gif[]> {
  const query = new URLSearchParams({
    ...params,
    key: TENOR_KEY,
    limit: String(LIMIT),
    media_filter: "minimal",
  });
  const response = await env.fetch(`${TENOR_URL}/${path}?${query}`, { signal });
  if (!response.ok) throw new Error(`Tenor returned ${response.status}`);
  const data: TenorResponse = await response.json();
  return data.results.flatMap((result) => {
    const [media] = result.media;
    if (!media) return [];
    const [width, height] = media.tinygif.dims;
    return [
      { height, media: media.gif.url, preview: media.tinygif.url, url: result.itemurl, width },
    ];
  });
}

export function loadGifs(query: string, signal?: AbortSignal): Promise<Gif[]> {
  return query ? fetchTenor("search", { q: query }, signal) : fetchTenor("trending", {}, signal);
}
