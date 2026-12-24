// Bun names Windows programs .exe on its own, and the swap has to look for that name.
export const BINARY = process.platform === "win32" ? "slock.exe" : "slock";

const FLAGS = [
  "--compile",
  // Ahead of time compiled JavaScript, about 40% less memory at idle than running server.js.
  "--aot",
  // The dev-only module stays unresolved on purpose: naming it as external turns trimming off.
  "--trim",
  "--disallow-code-generation-from-strings=strict",
];

export async function compileServer(dir: string): Promise<void> {
  if (!Bun.semver.satisfies(Bun.version, ">=1.5.0"))
    throw new Error(`--compile needs Bun 1.5 or newer, this is ${Bun.version}`);
  const build = Bun.spawn([process.execPath, "build", ...FLAGS, "--outfile", BINARY, "server.js"], {
    cwd: dir,
    stderr: "inherit",
    stdout: "inherit",
  });
  if ((await build.exited) !== 0) throw new Error("compiling the server failed");
}
