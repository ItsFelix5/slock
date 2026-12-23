import { describe, expect, test } from "bun:test";
import { parseUserId } from "@slock/slack";
import type { User } from "@slock/types";
import { accountNote } from "../../../../../packages/plugins/src/profile/client/views/UserAccountNote";

const user = (extra: Partial<User>): User => ({
  avatarColor: "#000",
  id: parseUserId("U1"),
  name: "Ann",
  ...extra,
});

const viewer = user({ teamId: "E1" });

describe("accountNote", () => {
  test("deactivated wins over every other state", () => {
    expect(accountNote(user({ deactivated: true, isExternal: true, teamId: "E2" }), viewer)).toBe(
      "Deactivated account",
    );
  });

  test("external wins over another team", () => {
    expect(accountNote(user({ isExternal: true, teamId: "E2" }), viewer)).toBe("External account");
  });

  test("a different team than the viewer is not in this workspace", () => {
    expect(accountNote(user({ teamId: "E2" }), viewer)).toBe("Not in this workspace");
  });

  test("names the other team once it is known", () => {
    expect(accountNote(user({ teamId: "E2" }), viewer, "Vercel")).toBe(
      "Not in this workspace (Vercel)",
    );
  });

  test("same team, unknown team, unknown viewer and bots get no note", () => {
    expect(accountNote(user({ teamId: "E1" }), viewer)).toBeUndefined();
    expect(accountNote(user({}), viewer)).toBeUndefined();
    expect(accountNote(user({ teamId: "E2" }), undefined)).toBeUndefined();
    expect(accountNote(user({ isBot: true, teamId: "E2" }), viewer)).toBeUndefined();
  });
});
