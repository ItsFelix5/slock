import { isRecord } from "@slock/core";
import { type Credentials, parseCredentials } from "@slock/plugins/slack/server/api/auth";
import { parseSnapshot, type Snapshot } from "../protocol/wire";

export type Session = { creds: Credentials; snapshot: Snapshot };

export type Secrets = {
  delete(): Promise<unknown>;
  get(): Promise<string | null>;
  set(value: string): Promise<unknown>;
};

export type Vault = {
  delete(name: string): Promise<boolean>;
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<unknown>;
};

export const systemVault = (service: string): Vault => ({
  delete: (name) => Bun.secrets.delete({ name, service }),
  get: (name) => Bun.secrets.get({ name, service }),
  set: (name, value) => Bun.secrets.set({ name, service, value }),
});

// Windows keeps at most 2560 bytes per entry and the rules alone can be longer, so the value is
// spread over numbered entries. Base64 keeps every character one byte, or two as UTF-16.
const PIECE = 1200;

export function splitSecrets(vault: Vault): Secrets {
  const name = (index: number) => `session.${index}`;
  const clearFrom = async (index: number) => {
    while (await vault.delete(name(index))) index++;
  };
  return {
    delete: () => clearFrom(0),
    async get() {
      let joined = "";
      for (let index = 0; ; index++) {
        const piece = await vault.get(name(index));
        if (piece === null) break;
        joined += piece;
      }
      return joined ? Buffer.from(joined, "base64").toString("utf8") : null;
    },
    async set(value) {
      const encoded = Buffer.from(value, "utf8").toString("base64");
      let index = 0;
      for (let at = 0; at < encoded.length; at += PIECE)
        await vault.set(name(index++), encoded.slice(at, at + PIECE));
      await clearFrom(index);
    },
  };
}

export const keyring = splitSecrets(systemVault("app.slock.Desktop"));

function parseSession(raw: string): Session | undefined {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return;
  }
  if (!isRecord(value)) return;
  const creds = parseCredentials(value.creds);
  const snapshot = parseSnapshot(value.snapshot);
  return creds.ok && snapshot ? { creds: creds.credentials, snapshot } : undefined;
}

// Held in memory only. It reaches the keyring when the user asks to stay signed in.
export function createSessionStore(secrets: Secrets) {
  let current: Session | undefined;
  let stay = false;
  const save = () => secrets.set(JSON.stringify(current));

  return {
    current: () => current,
    staysSignedIn: () => stay,
    async restore() {
      const raw = await secrets.get();
      current = raw ? parseSession(raw) : undefined;
      stay = !!current;
    },
    async update(session: Session) {
      current = session;
      if (stay) await save();
    },
    async setStaySignedIn(on: boolean) {
      if (!on) await secrets.delete();
      else if (current) await save();
      else throw new Error("nothing to remember yet");
      stay = on;
    },
    async forget() {
      current = undefined;
      stay = false;
      await secrets.delete();
    },
  };
}

export type SessionStore = ReturnType<typeof createSessionStore>;
