import { extractRepo, resolveCommit } from "./bootstrap";

type GithubRef = { owner: string; repo: string; ref?: string; subpath: string };

const TREE_OR_BLOB = /^(?:tree|blob)$/;
const GIT_SUFFIX = /\.git$/;

export function parseGithub(url: string, hashRef?: string): GithubRef {
  const { hostname, pathname } = new URL(url);
  if (hostname !== "github.com") throw new Error(`${url}: only github.com urls are supported`);
  const [owner, rawRepo, kind, ref, ...rest] = pathname.split("/").filter(Boolean);
  if (!(owner && rawRepo)) throw new Error(`${url}: expected github.com/<owner>/<repo>`);
  const repo = rawRepo.replace(GIT_SUFFIX, "");
  const tree = kind !== undefined && TREE_OR_BLOB.test(kind);
  return {
    owner,
    ref: hashRef ?? (tree ? ref : undefined),
    repo,
    subpath: tree ? rest.join("/") : "",
  };
}

export type Download = { label: string; commit: string; bytes: number; root: string };

export async function downloadRepo(
  { owner, ref, repo }: GithubRef,
  into: string,
): Promise<Download> {
  const base = `${owner}/${repo}`;
  const commit = await resolveCommit(base, ref ?? "HEAD");
  const { bytes, root } = await extractRepo(base, commit, into);
  return { bytes, commit: commit.slice(0, 7), label: `github.com/${base}`, root };
}
