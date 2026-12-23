import { afterEach, describe, expect, test } from "bun:test";

process.env.TZ = "America/Los_Angeles";

import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import { mapUser } from "@slock/slack";
import { querySuggestions } from "../../../../../packages/plugins/src/search/client/views/querySuggestions";
import { createFakeEnv, partialService } from "../../../../support/core";

let host: ReturnType<typeof createHost> | undefined;

function boot(start: number) {
  const env = createFakeEnv(1, start);
  host = createHost({ env, reactive: solidReactive });
  setHost(host);
}

afterEach(() => host?.stop());

async function bootPrefs() {
  host = createHost({ env: createFakeEnv(), reactive: solidReactive });
  setHost(host);
  await host.register({
    id: "prefs",
    setup: (ctx) =>
      ctx.provide("prefs", partialService<Services["prefs"] & object>({ frecencyScore: () => 0 })),
  });
}

const values = (query: string) =>
  querySuggestions(query, query.length, [], []).map((suggestion) => suggestion.value);

describe("date modifiers use the local calendar day", () => {
  test("after: offsets count from the local day, not UTC", () => {
    boot(Date.UTC(2026, 0, 15, 2, 0));
    expect(values("after:")).toEqual(["after:2026-01-14", "after:2026-01-13", "after:2026-01-07"]);
  });

  test("during: names the current and previous month in local time", () => {
    boot(new Date(2026, 2, 31, 12).getTime());
    expect(values("during:")).toEqual(
      ["today", "yesterday", "week", "march", "february", "2026"].map((v) => `during:${v}`),
    );
  });
});

describe("value modifiers", () => {
  test("a finished value closes the list so Enter searches", () => {
    boot(0);
    expect(values("is:thread")).toEqual([]);
    expect(values("-Is:thr")).toEqual(["-is:thread"]);
  });

  test("emoji values match with or without the colon", () => {
    boot(0);
    expect(values("hasmy::ey")).toEqual(["hasmy::eyes:"]);
    expect(values("hasmy:ey")).toEqual(["hasmy::eyes:"]);
  });
});

describe("words without a filter", () => {
  const users = [mapUser({ id: "UANN", name: "ann" })];
  const channels = [{ id: "C1", name: "general" }];
  const bare = async (query: string, context: { sigils?: boolean; words?: boolean }) => {
    await bootPrefs();
    return querySuggestions(query, query.length, users, channels, context).map(
      (suggestion) => suggestion.value,
    );
  };

  test("@ offers each way to filter by a person", async () => {
    expect(await bare("hi @an", { sigils: true })).toEqual([
      "from:<@UANN>",
      "in:<@UANN>",
      "with:<@UANN>",
    ]);
    expect(await bare("-@an", { sigils: true })).toContain("-from:<@UANN>");
  });

  test("# offers the channel filter", async () => {
    expect(await bare("#gen", { sigils: true })).toEqual(["in:<#C1>"]);
  });

  test("the start of a filter name completes it", async () => {
    expect(await bare("fro", { words: true })).toEqual(["from:"]);
    expect(await bare("f", { words: true })).toEqual([]);
  });

  test("a prefix in the switcher is not a filter", async () => {
    expect(await bare("@an", {})).toEqual([]);
  });
});

describe("pinned people", () => {
  const me = mapUser({ id: "UME", name: "felix" });
  const dm = mapUser({ id: "UDM", name: "dana" });

  test("from: offers you first, with your own avatar", async () => {
    await bootPrefs();
    const [first] = querySuggestions("from:", 5, [], [], { currentUser: me });
    expect(first?.value).toBe("from:<@UME>");
    expect(first?.user).toMatchObject({ id: me.id });
  });

  test("with: offers the open conversation first, with their avatar", async () => {
    await bootPrefs();
    const [first] = querySuggestions("with:", 5, [], [], { currentDmUser: dm });
    expect(first?.value).toBe("with:<@UDM>");
    expect(first?.user).toMatchObject({ id: dm.id });
  });
});
