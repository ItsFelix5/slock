import { beforeEach, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import { createRoot, flush } from "solid-js";
import {
  createPendingFileState,
  createPendingFilesStore,
} from "../../../../../packages/plugins/src/composer/client/lib/pendingFiles";
import { createFakeEnv, partialService } from "../../../../support/core";

let flashed: string[] = [];

beforeEach(async () => {
  flashed = [];
  const host = createHost({ env: createFakeEnv(), reactive: solidReactive });
  setHost(host);
  await host.register({
    id: "feedback",
    setup: (ctx) =>
      ctx.provide(
        "feedback",
        partialService<Services["feedback"]>({ flash: (_, message) => flashed.push(message) }),
      ),
  });
});

const picked = (count: number) => Array.from({ length: count }, (_, i) => new File([], `${i}.txt`));

function state(attached: number) {
  return createRoot(() =>
    createPendingFileState({
      attached: () => attached,
      disabled: () => false,
      draftKey: () => "C1",
      feedbackKey: () => "C1",
      store: createPendingFilesStore(),
    }),
  );
}

describe("files per message", () => {
  test.each([
    { attached: 0, adding: 10, kept: 10, warned: 0 },
    { attached: 0, adding: 12, kept: 10, warned: 1 },
    { attached: 8, adding: 3, kept: 2, warned: 1 },
    { attached: 11, adding: 1, kept: 0, warned: 1 },
  ])("$attached attached plus $adding keeps $kept", ({ attached, adding, kept, warned }) => {
    const pending = state(attached);
    pending.add(picked(adding));
    flush();
    expect(pending.files()).toHaveLength(kept);
    expect(flashed).toHaveLength(warned);
  });
});
