import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost } from "@slock/core/services";
import type { BlockElement, CardBlock, ContainerBlock } from "@slock/types";
import BlockKit from "../../../packages/blockkit/src/BlockKit";
import { createFakeEnv } from "../../support/core";
import { mount, unmountAll } from "../../support/dom";

beforeAll(() => {
  setHost(createHost({ env: createFakeEnv() }));
});

afterEach(unmountAll);

const button = (label: string, style?: "primary" | "danger"): BlockElement => ({
  action_id: label,
  style,
  text: { text: label, type: "plain_text" },
  type: "button",
});

const card = (actions: BlockElement[]): CardBlock => ({
  actions,
  title: { text: "Card", type: "mrkdwn" },
  type: "card",
});

describe("card block", () => {
  test("puts danger first, primary last and caps actions at 3", () => {
    const block = card([
      button("ok", "primary"),
      button("plain"),
      button("del", "danger"),
      button("extra"),
    ]);
    const root = mount(() => <BlockKit blocks={[block]} />);
    const labels = [...root.querySelectorAll(".bk-card-actions button")].map((b) =>
      b.textContent?.trim(),
    );
    expect(labels).toEqual(["del", "plain", "ok"]);
  });

  test("carousel shows at most 10 cards", () => {
    const cards = Array.from({ length: 12 }, () => card([]));
    const root = mount(() => <BlockKit blocks={[{ elements: cards, type: "carousel" }]} />);
    expect(root.querySelectorAll(".bk-carousel > *").length).toBe(10);
  });
});

describe("container block", () => {
  const container = (overrides: Partial<ContainerBlock>): ContainerBlock => ({
    child_blocks: [{ text: { text: "inside", type: "mrkdwn" }, type: "section" }],
    is_collapsible: true,
    title: { text: "Title", type: "mrkdwn" },
    type: "container",
    ...overrides,
  });

  test("starts expanded unless default_collapsed is true", () => {
    const open = mount(() => <BlockKit blocks={[container({})]} />);
    expect(open.textContent).toContain("inside");
    const closed = mount(() => <BlockKit blocks={[container({ default_collapsed: true })]} />);
    expect(closed.textContent).not.toContain("inside");
  });
});
