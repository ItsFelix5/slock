import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost } from "@slock/core/services";
import {
  createEmojiCache,
  EMOJI_TTL_MS,
} from "../../../../packages/plugins/src/emoji/server/cache";
import { createFakeEnv, type FakeEnv } from "../../../support/core";

const creds = { domain: "a.slack.com", route: "E1:T1", slackSession: "s", token: "t" };
const list = (...names: string[]) =>
  Response.json({
    emoji: Object.fromEntries(names.map((name) => [name, `https://img/${name}`])),
    ok: true,
  });

const namesOf = async (cache: ReturnType<typeof createEmojiCache>): Promise<string[]> =>
  Object.keys(JSON.parse((await cache.listJson(creds)).body).versions);

let env: FakeEnv;
let host: ReturnType<typeof createHost>;

beforeEach(() => {
  env = createFakeEnv();
  host = createHost({ env });
  setHost(host);
});

afterEach(async () => {
  await host.stop();
});

describe("emoji cache", () => {
  test("a failed list is not remembered", async () => {
    const cache = createEmojiCache();
    env.fetch.respond(/emoji.list/, () => Response.json({ error: "ratelimited", ok: false }));
    await expect(cache.listJson(creds)).rejects.toThrow("ratelimited");
    env.fetch.respond(/emoji.list/, () => list("party"));
    expect(await namesOf(cache)).toEqual(["party"]);
  });

  test("changes patch the list without asking Slack again", async () => {
    const cache = createEmojiCache();
    env.fetch.hold(/emoji.list/);
    const first = cache.listJson(creds);
    cache.apply(creds, {
      name: "wave",
      subtype: "add",
      type: "emoji_changed",
      value: "https://img/wave",
    });
    env.fetch.pending()[0]?.resolve(list("party"));
    await first;
    expect(await namesOf(cache)).toEqual(["party", "wave"]);
    const removed = cache.apply(creds, {
      names: ["party"],
      subtype: "remove",
      type: "emoji_changed",
    });
    expect(removed).toMatchObject({ changed: ["party"] });
    expect(await namesOf(cache)).toEqual(["wave"]);
    expect(env.fetch.pending()).toHaveLength(0);
  });

  test("an alias names the emoji it ends at, custom or built in", async () => {
    const cache = createEmojiCache();
    env.fetch.respond(/emoji.list/, () =>
      Response.json({
        emoji: {
          birb: "alias:parrot",
          bird: "alias:birb",
          parrot: "https://img/parrot",
          yep: "alias:thumbsup",
        },
        ok: true,
      }),
    );
    const { aliases, versions } = JSON.parse((await cache.listJson(creds)).body);
    expect(aliases).toEqual({ birb: "parrot", bird: "parrot", yep: "thumbsup" });
    expect(Object.keys(versions)).toEqual(["birb", "bird", "parrot"]);
    const added = cache.apply(creds, {
      name: "polly",
      subtype: "add",
      type: "emoji_changed",
      value: "alias:parrot",
    });
    expect(added).toMatchObject({ aliases: { polly: "parrot" }, changed: ["polly"] });
  });

  test("a list is fetched again once it is older than the lifetime", async () => {
    const cache = createEmojiCache();
    env.fetch.respond(/emoji.list/, () => list("party"));
    expect(await namesOf(cache)).toEqual(["party"]);
    env.advance(EMOJI_TTL_MS - 1);
    expect(await namesOf(cache)).toEqual(["party"]);
    expect(env.fetch.calls).toHaveLength(1);
    env.fetch.respond(/emoji.list/, () => list("party", "wave"));
    env.advance(1);
    expect(await namesOf(cache)).toEqual(["party", "wave"]);
    expect(env.fetch.calls).toHaveLength(2);
  });
});
