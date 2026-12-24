// Runs a command on CI and, if it fails, puts the end of its output in an annotation, which can
// be read without access to the full log. Usage: bun test/support/ciReport.ts <name> <command...>
const [name = "step", ...command] = Bun.argv.slice(2);
const child = Bun.spawn(command, { stderr: "pipe", stdout: "pipe" });
let tail = "";
const forward = async (stream: ReadableStream<Uint8Array>) => {
  for await (const chunk of stream) {
    process.stdout.write(chunk);
    tail = (tail + new TextDecoder().decode(chunk)).slice(-3500);
  }
};
await Promise.all([forward(child.stdout), forward(child.stderr)]);
const code = await child.exited;
const escaped = tail.replaceAll("%", "%25").replaceAll("\r", "").replaceAll("\n", "%0A");
const level = code === 0 ? "notice" : "error";
console.log(`::${level} title=${name} (${process.platform})::${escaped}`);
process.exit(code);
