import { dirname } from "node:path";
import { bootModule } from "./bootModule";
import { renderIndexHtml } from "./indexHtml";
import {
  LIB_BUNDLES,
  type LibExports,
  type LibUrls,
  libShims,
  libStubs,
  libsModule,
  probeLibExports,
} from "./libs";
import {
  type Built,
  entryCss,
  mergeStylesheets,
  type Outputs,
  runBuildResult,
  staticImports,
  stemOf,
  toUrl,
  withoutEmptySourceMaps,
} from "./outputs";
import { unitResolver } from "./resolve";
import { solidJsx, solidPlugin } from "./solid";
import type { Unit } from "./units";
import { virtualModule } from "./virtual";

export type ClientBuild = {
  files: Map<string, Built>;
  importMap: string;
  entry: string;
  preloads: string[];
  html(preloadBootstrap: boolean): string;
};

const NAMING = {
  asset: "assets/[name]-[hash].[ext]",
  chunk: "assets/[name]-[hash].[ext]",
};
const PLUGIN_SOURCE = /[\\/]packages[\\/]plugins[\\/]src[\\/].*\.[jt]sx?$/;
const BOOT_ID = "slock-boot";
const VENDORED = /node_modules[\\/]/;
const NAMED_DUPLICATES = 5;

export type Base = {
  inputs: Set<string>;
  outputs: Outputs;
  stubs: Map<string, Built>;
  libUrls: LibUrls;
  exports: LibExports;
  imports: Record<string, string>;
  stylesheets: string[];
};

// Bun 1.5 bundles for production unless told otherwise, and the dev server wants Solid's checks.
const conditionsFor = (minify: boolean) => (minify ? [] : ["development"]);

export async function buildBase(minify: boolean): Promise<Base> {
  const [{ metafile, outputs }, exports] = await Promise.all([
    runBuildResult({
      conditions: conditionsFor(minify),
      entrypoints: [...LIB_BUNDLES],
      external: ["/public/*"],
      metafile: true,
      minify,
      naming: { ...NAMING, entry: "assets/[name]-[hash].[ext]" },
      plugins: [
        solidPlugin,
        ...LIB_BUNDLES.map((bundle) => virtualModule(bundle, () => libsModule(bundle))),
      ],
      sourcemap: "linked",
      splitting: true,
      target: "browser",
    }),
    probeLibExports(),
  ]);
  // Splitting can name a shared chunk after a bundle too, so only entry points count.
  const entries = outputs
    .filter(({ kind }) => kind === "entry-point")
    .map(({ path }) => toUrl(path));
  const urlOf = (bundle: string) => {
    const url = entries.find((url) => url.endsWith(".js") && stemOf(url) === bundle);
    if (!url) throw new Error(`Build produced no ${bundle} bundle`);
    return url;
  };
  const libUrls = { libs: urlOf("libs"), "libs-editor": urlOf("libs-editor") };
  const stubs = new Map<string, Built>();
  const imports: Record<string, string> = {};
  for (const { code, specifier, url } of libStubs(exports, libUrls)) {
    stubs.set(url, { contents: new Blob([code]), contentType: "text/javascript" });
    imports[specifier] = url;
  }
  return {
    exports,
    imports,
    inputs: new Set(Object.keys(metafile?.inputs ?? {})),
    libUrls,
    outputs,
    stubs,
    stylesheets: entryCss(outputs, new Set(LIB_BUNDLES)),
  };
}

async function startupClosure(
  sources: Map<string, Blob>,
  imports: Record<string, string>,
  entry: string,
): Promise<string[]> {
  const seen = new Set<string>();
  const visit = async (url: string): Promise<void> => {
    const blob = sources.get(url);
    if (seen.has(url) || !blob) return;
    seen.add(url);
    for (const spec of staticImports(await blob.text())) {
      const next = spec.startsWith("./")
        ? `${dirname(url)}/${spec.slice(2)}`
        : spec.startsWith("/")
          ? spec
          : imports[spec];
      if (next) await visit(next);
    }
  };
  await visit(entry);
  seen.delete(entry);
  return [...seen];
}

// A module in both bundles runs twice, and instanceof across the copies silently fails.
function assertSingleCopies(shared: Set<string>, linked: string[]) {
  const doubled = linked.filter((path) => VENDORED.test(path) && shared.has(path));
  if (doubled.length === 0) return;
  const named = doubled.slice(0, NAMED_DUPLICATES).join(", ");
  throw new Error(`Bundled twice, add the import to LIB_SLUGS in installer/src/libs.ts: ${named}`);
}

export async function linkClient(units: Unit[], base: Base, minify: boolean): Promise<ClientBuild> {
  const roots = new Map(units.map((unit) => [unit.manifest.id, unit.dir]));
  const { metafile, outputs } = await runBuildResult({
    conditions: conditionsFor(minify),
    entrypoints: [BOOT_ID],
    external: Object.values(base.libUrls),
    metafile: true,
    minify,
    naming: { ...NAMING, entry: "assets/boot-[hash].[ext]" },
    plugins: [
      libShims(base.exports, base.libUrls),
      unitResolver(roots),
      solidJsx(PLUGIN_SOURCE),
      virtualModule(BOOT_ID, () => bootModule(units)),
    ],
    sourcemap: "linked",
    splitting: true,
    target: "browser",
  });
  assertSingleCopies(base.inputs, Object.keys(metafile?.inputs ?? {}));
  const entry = outputs.map(({ path }) => toUrl(path)).find((url) => stemOf(url) === "boot");
  if (!entry) throw new Error("Build produced no entry point");

  const files = new Map<string, Built>();
  const kept = [
    ...(await withoutEmptySourceMaps(base.outputs)),
    ...(await withoutEmptySourceMaps(outputs)),
  ];
  const stale = new Set(
    outputs
      .map(({ path }) => toUrl(path))
      .filter((url) => url.endsWith(".css") && stemOf(url) !== "boot"),
  );
  const sources = new Map<string, Blob>();
  for (const [url, { contents }] of base.stubs) {
    files.set(url, { contents, contentType: contents.type });
  }
  for (const { path, contents } of kept) {
    const url = toUrl(path);
    if (stale.has(url)) continue;
    files.set(url, { contents, contentType: contents.type });
    if (url.endsWith(".js")) sources.set(url, contents);
  }
  const { imports } = base;
  const importMap = JSON.stringify({ imports });
  const preloads = await startupClosure(sources, imports, entry);
  const stylesheet = await mergeStylesheets(files, [
    ...base.stylesheets,
    ...entryCss(outputs, new Set(["boot"])),
  ]);
  const parts = { entry, importMap, preloads, stylesheets: [stylesheet] };
  return {
    entry,
    files,
    html: (preloadBootstrap) => renderIndexHtml(parts, preloadBootstrap),
    importMap,
    preloads,
  };
}
