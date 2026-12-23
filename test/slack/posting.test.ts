import { describe, expect, test } from "bun:test";
import type { RawChannel, User } from "@slock/types";
import { mapChannelPosting, mapPostingPermissions } from "../../packages/slack/src/map/channels";
import { postingLimit } from "../../packages/slack/src/posting";
import { uid } from "../support/slack";

const member: User = { avatarColor: "", id: uid("U1"), name: "me" };
const admin: User = { ...member, isWorkspaceAdmin: true };

const adminsOnly = mapPostingPermissions({
  post: { type: ["admin"] },
  thread: { type: ["admin"] },
});

describe("postingLimit", () => {
  test("a channel without rules is open", () => {
    expect(postingLimit(undefined, member)).toBeUndefined();
    expect(postingLimit({}, member)).toBeUndefined();
    expect(postingLimit(mapPostingPermissions({ post: { type: ["ra"] } }), member)).toBeUndefined();
  });

  test("admin only posting blocks members and lets admins and exceptions in", () => {
    expect(postingLimit(adminsOnly, member)).toBe("all");
    expect(postingLimit(adminsOnly, admin)).toBeUndefined();
    const withException = mapPostingPermissions({
      post: { type: ["admin"], user: ["U1"] },
      thread: { type: ["admin"] },
    });
    expect(postingLimit(withException, member)).toBeUndefined();
  });

  test("an unrestricted thread rule means only top level is blocked", () => {
    const threadsOpen = mapPostingPermissions({
      post: { type: ["admin"] },
      thread: { type: ["ra"] },
    });
    expect(postingLimit(threadsOpen, member)).toBe("topLevel");
  });

  test("an empty rule blocks everyone", () => {
    expect(postingLimit(mapPostingPermissions({ post: {}, thread: {} }), admin)).toBe("all");
  });

  test("server computed flags win over rules", () => {
    expect(
      postingLimit({ ...adminsOnly, readOnly: false, threadOnly: false }, member),
    ).toBeUndefined();
    expect(postingLimit({ threadOnly: true }, admin)).toBe("topLevel");
    expect(postingLimit({ readOnly: true }, admin)).toBe("all");
  });

  test("the viewer is unknown until the user loads", () => {
    expect(postingLimit(adminsOnly, undefined)).toBeUndefined();
  });
});

describe("mapChannelPosting", () => {
  test("reads the channel properties and flags", () => {
    const raw: RawChannel = {
      id: "C1",
      is_thread_only: true,
      properties: {
        posting_restricted_to: { type: ["admin"], user: ["U2"] },
        threads_restricted_to: { role: ["regular"] },
      },
    };
    expect(mapChannelPosting(raw)).toEqual({
      post: { type: "admin", userIds: [uid("U2")] },
      readOnly: undefined,
      thread: { type: "regular", userIds: [] },
      threadOnly: true,
    });
  });
});
