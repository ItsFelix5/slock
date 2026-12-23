import { afterEach, describe, expect, test } from "bun:test";
import type { AlertBlock, PlanBlock, TaskCardBlock } from "@slock/types";
import BlockKit from "../../../packages/blockkit/src/BlockKit";
import { mount, unmountAll } from "../../support/dom";

afterEach(unmountAll);

const alert = (level?: AlertBlock["level"]): AlertBlock => ({
  level,
  text: { text: "Heads up", type: "plain_text" },
  type: "alert",
});

const task = (
  status: TaskCardBlock["status"],
  extra: Partial<TaskCardBlock> = {},
): TaskCardBlock => ({
  status,
  task_id: status,
  title: `Task ${status}`,
  type: "task_card",
  ...extra,
});

const note = {
  elements: [{ elements: [{ text: "output", type: "text" }], type: "rich_text_section" }],
  type: "rich_text",
} satisfies TaskCardBlock["output"];

describe("alert block", () => {
  test("renders text with a level class and icon", () => {
    const root = mount(() => <BlockKit blocks={[alert("warning")]} />);
    const el = root.querySelector(".bk-alert--warning");
    expect(el?.textContent).toContain("Heads up");
    expect(el?.querySelector(".bk-alert-icon")).not.toBeNull();
  });

  test("defaults to the default level", () => {
    const root = mount(() => <BlockKit blocks={[alert()]} />);
    expect(root.querySelector(".bk-alert--default")).not.toBeNull();
  });
});

describe("task card", () => {
  test("a task with output expands, open while in progress", () => {
    const root = mount(() => <BlockKit blocks={[task("in_progress", { output: note })]} />);
    expect(root.querySelector("details")?.hasAttribute("open")).toBe(true);
    unmountAll();
    const done = mount(() => <BlockKit blocks={[task("complete", { output: note })]} />);
    expect(done.querySelector("details")?.hasAttribute("open")).toBe(false);
  });

  test("a task without a body is a plain row", () => {
    const root = mount(() => <BlockKit blocks={[task("complete")]} />);
    expect(root.querySelector("details")).toBeNull();
    expect(root.textContent).toContain("Task complete");
  });

  test("hide_title drops the title text", () => {
    const root = mount(() => (
      <BlockKit blocks={[task("complete", { hide_title: true, output: note })]} />
    ));
    expect(root.querySelector(".bk-task-title")).toBeNull();
  });

  test("error status gets the error class", () => {
    const root = mount(() => <BlockKit blocks={[task("error")]} />);
    expect(root.querySelector(".bk-task-status--error")).not.toBeNull();
  });
});

describe("plan block", () => {
  const plan = (statuses: TaskCardBlock["status"][]): PlanBlock => ({
    tasks: statuses.map((s, i) => task(s, { task_id: String(i) })),
    title: "Research",
    type: "plan",
  });

  test("shows progress and rolls status up", () => {
    const root = mount(() => <BlockKit blocks={[plan(["complete", "in_progress"])]} />);
    expect(root.querySelector(".bk-task-meta")?.textContent).toBe("1/2");
    expect(root.querySelector(".bk-task-status--in_progress")).not.toBeNull();
  });

  test("any error marks the plan as failed", () => {
    const root = mount(() => <BlockKit blocks={[plan(["complete", "error"])]} />);
    expect(root.querySelector(".bk-disclosure > summary .bk-task-status--error")).not.toBeNull();
  });
});
