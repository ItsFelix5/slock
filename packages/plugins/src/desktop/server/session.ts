import { isRecord } from "@slock/core";
import { type Credentials, parseCredentials } from "@slock/plugins/slack/server/api/auth";
import { parseSnapshot, type Snapshot } from "../protocol/wire";

export type Session = { creds: Credentials; snapshot: Snapshot };

export type Secrets = {
  delete(): Promise<unknown>;
  get(): Promise<string | null>;
  set(value: string): Promise<unknown>;
};

const ENTRY = { name: "session", service: "app.slock.Desktop" };

export const keyring: Secrets = {
  delete: () => Bun.secrets.delete(ENTRY),
  get: () => Bun.secrets.get(ENTRY),
  set: (value) => Bun.secrets.set({ ...ENTRY, value }),
};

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
