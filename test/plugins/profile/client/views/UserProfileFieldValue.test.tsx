import { afterEach, expect, test } from "bun:test";
import type { Services } from "@slock/core/types";
import { flush } from "solid-js";
import { createFakeEnv, partialService } from "../../../../support/core";
import { mount, unmountAll } from "../../../../support/dom";
import { jsonReply, settle, startQueryHost } from "../../../../support/queryHost";

afterEach(unmountAll);

async function showFileField(value: string, reply: () => Response) {
  const env = createFakeEnv();
  await startQueryHost(env, {
    id: "users",
    setup: (ctx) => ctx.provide("users", partialService<Services["users"]>({})),
  });
  env.fetch.respond(/\/api\/files\/.*\/detail/, reply);
  const { default: UserProfileFieldValue } = await import(
    "../../../../../packages/plugins/src/profile/client/views/UserProfileFieldValue"
  );
  const root = mount(() => <UserProfileFieldValue type="file" value={value} />);
  flush();
  return root;
}

test("a file Slack won't show says so instead of showing its id", async () => {
  const root = await showFileField("F0B8XABEV1P", () =>
    jsonReply({ error: "file_not_found" }, 502),
  );
  expect(root.textContent).toBe("Loading file…");
  await settle();
  expect(root.textContent).toBe("File unavailable");
});

test("a value that is not a file id is unavailable too", async () => {
  const root = await showFileField("nonsense", () => jsonReply({}));
  await settle();
  expect(root.textContent).toBe("File unavailable");
});
