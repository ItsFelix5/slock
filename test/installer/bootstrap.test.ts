import { expect, test } from "bun:test";
import { planRun } from "../../packages/installer/src/bootstrap";

test("the copy inside an instance works on it and keeps to where it came from", () => {
  const recorded = { ref: "next", repo: "someone/slock" };
  expect(planRun(["update"], "/home/me/slock", recorded, {})).toEqual({
    args: ["update", "--dir", "/home/me/slock"],
    origin: recorded,
  });
  expect(planRun(["update", "--dir", "/other"], "/home/me/slock", recorded, {}).args).toEqual([
    "update",
    "--dir",
    "/other",
  ]);
});

test("a downloaded copy fetches the default branch and leaves the arguments alone", () => {
  expect(planRun(["install", "desktop-app", "--compile"], "/tmp", undefined, {})).toEqual({
    args: ["install", "desktop-app", "--compile"],
    origin: { ref: "HEAD", repo: "itsfelix5/slock" },
  });
});

test("takes the ref from the flag, then the environment, and keeps it from the installer", () => {
  const env = { SLOCK_REF: "from-env" };
  expect(planRun(["update", "--ref", "v2"], "/i", { ref: "old" }, env)).toMatchObject({
    args: ["update", "--dir", "/i"],
    origin: { ref: "v2" },
  });
  expect(planRun(["update"], "/i", { ref: "old" }, env).origin.ref).toBe("from-env");
});
