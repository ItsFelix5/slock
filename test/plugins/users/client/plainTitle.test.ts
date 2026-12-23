import { expect, test } from "bun:test";
import type { Services } from "@slock/core/types";
import { createFakeEnv, partialService } from "../../../support/core";
import { startQueryHost } from "../../../support/queryHost";
import { user } from "./startUsers";

test("escaped titles with mentions read as plain text", async () => {
  await startQueryHost(createFakeEnv(), {
    id: "names",
    setup: (ctx) => {
      ctx.provide("titles", partialService<Services["titles"]>({ label: () => "#general" }));
      ctx.provide(
        "users",
        partialService<Services["users"]>({ userById: (id) => user(id, "ada") }),
      );
    },
  });
  const { plainTitle } = await import("../../../../packages/plugins/src/users/client/api");

  expect(plainTitle("<#C0M8PUPU6> Guidelines")).toBe("#general Guidelines");
  expect(plainTitle("<#C0M8PUPU6|rules> by <@U1>")).toBe("#rules by @ada");
  expect(plainTitle("&lt;#C0M8PUPU6&gt; Guidelines")).toBe("#general Guidelines");
  expect(plainTitle("Fish &amp; Chips &lt;tag&gt;")).toBe("Fish & Chips <tag>");
  expect(plainTitle("a <b> & <!here>")).toBe("a <b> & <!here>");
});
