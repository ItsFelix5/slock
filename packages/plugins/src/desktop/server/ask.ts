import { createInterface } from "node:readline/promises";

const YES = /^y(es)?$/i;

// Yes only when somebody is there to say so.
export async function ask(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return YES.test((await lines.question(`${question} [y/N] `)).trim());
  } finally {
    lines.close();
  }
}
