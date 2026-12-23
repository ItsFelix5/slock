import { afterEach, describe, expect, test } from "bun:test";
import { createRoot, flush } from "solid-js";
import { createFeedPagination } from "../../../../../../packages/plugins/src/messages/client/api/pane/scroll/feedPagination";
import { message, slackTs } from "../../messageFixture";
import { createScrollFeed } from "./scrollFeedFixture";

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = "";
});

function paginate(options: {
  rows?: number;
  size: () => number;
  canLoadOlder?: () => boolean;
  canLoadNewer?: () => boolean;
  settle?: (container: HTMLElement) => void;
}) {
  const loads: string[] = [];
  const fixture = createScrollFeed(
    Array.from({ length: options.rows ?? 3 }, () => 50),
    600,
  );
  const pagination = createRoot((dispose) => {
    disposers.push(dispose);
    return createFeedPagination({
      busy: () => false,
      canLoadNewer: options.canLoadNewer ?? (() => false),
      canLoadOlder: options.canLoadOlder ?? (() => true),
      loadNewer: () => loads.push("newer"),
      loadOlder: () => loads.push("older"),
      ready: () => true,
      scroller: () => fixture.container,
      settle: () => options.settle?.(fixture.container),
      loaded: () => Array.from({ length: options.size() }, (_, i) => message(slackTs(i + 1))),
    });
  });
  return { fixture, loads, pagination };
}

describe("pagination", () => {
  test("a short list loads older history once per loaded window", () => {
    let size = 3;
    const { loads, pagination } = paginate({ size: () => size });
    pagination.check(undefined);
    expect(loads).toEqual(["older"]);
    pagination.check(undefined);
    expect(loads).toEqual(["older"]);
    size = 6;
    pagination.check(undefined);
    expect(loads).toEqual(["older", "older"]);
  });

  test("layout checks never load the edge opposite to the last load", () => {
    let size = 3;
    const { loads, pagination } = paginate({
      canLoadNewer: () => true,
      rows: 30,
      size: () => size,
    });
    pagination.check("newer");
    const afterNewer = [...loads];
    expect(afterNewer.at(-1)).toBe("newer");
    for (const next of [4, 3, 4, 3]) {
      size = next;
      pagination.check(undefined);
    }
    expect(loads).toEqual(afterNewer);
  });

  test("a reset lets the layout check load the edge a jump landed on", () => {
    let size = 3;
    const { loads, pagination } = paginate({
      canLoadNewer: () => true,
      rows: 30,
      size: () => size,
    });
    pagination.check("newer");
    size = 4;
    pagination.check(undefined);
    expect(loads).toEqual(["newer"]);
    pagination.reset();
    pagination.check(undefined);
    expect(loads.length).toBe(2);
  });

  test("a size change settles the feed before measuring it", () => {
    const { fixture, loads } = paginate({
      rows: 60,
      settle: (container) => {
        container.scrollTop = container.scrollHeight;
      },
      size: () => 60,
    });
    flush();
    expect(fixture.container.scrollTop).toBe(2400);
    expect(loads).toEqual([]);
  });

  test("nothing loads when no page is available", () => {
    const { loads, pagination } = paginate({ canLoadOlder: () => false, size: () => 3 });
    pagination.check(undefined);
    expect(loads).toEqual([]);
  });
});
