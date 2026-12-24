import type { Snapshot } from "../../../../packages/plugins/src/desktop/protocol/wire";
import type { Secrets, Session } from "../../../../packages/plugins/src/desktop/server/session";

export const creds = {
  domain: "team.slack.com",
  route: "T1:T1",
  slackSession: "xoxd-1",
  token: "xoxc-1",
};

export function snapshot(changes: Partial<Snapshot["rules"]> = {}): Snapshot {
  return {
    enabled: true,
    rules: {
      custom: [],
      muted: [],
      notifyAll: [],
      overrides: {},
      pingwords: [],
      sections: {},
      vipOverridesDnd: false,
      vips: [],
      ...changes,
    },
    showText: true,
  };
}

export const session = (changes: Partial<Snapshot["rules"]> = {}): Session => ({
  creds,
  snapshot: snapshot(changes),
});

export function fakeSecrets(initial: string | null = null) {
  const kept = { value: initial };
  const secrets: Secrets = {
    delete: () => {
      kept.value = null;
      return Promise.resolve();
    },
    get: () => Promise.resolve(kept.value),
    set: (value) => {
      kept.value = value;
      return Promise.resolve();
    },
  };
  return { kept, secrets };
}
