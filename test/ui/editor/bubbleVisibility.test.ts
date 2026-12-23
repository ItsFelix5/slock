import { describe, expect, test } from "bun:test";
import { visibleSpan } from "../../../packages/ui/src/editor/format/bubbleVisibility";

describe("visibleSpan", () => {
  test("covers a selection inside the visible editor", () => {
    expect(visibleSpan({ bottom: 40, top: 10 }, {}, 100)).toEqual({ height: 30, top: 10 });
  });

  test("hides inside a code block", () => {
    expect(visibleSpan({ bottom: 40, top: 10 }, { "code-block": true }, 100)).toBeNull();
  });

  test("clips a selection longer than the editor to what shows", () => {
    expect(visibleSpan({ bottom: 400, top: -300 }, {}, 100)).toEqual({ height: 100, top: 0 });
    expect(visibleSpan({ bottom: 100.4, top: 60 }, {}, 100)).toEqual({ height: 40, top: 60 });
  });

  test("hides when the selection is scrolled fully out of view", () => {
    expect(visibleSpan({ bottom: -1, top: -30 }, {}, 100)).toBeNull();
    expect(visibleSpan({ bottom: 130, top: 101 }, {}, 100)).toBeNull();
  });
});
