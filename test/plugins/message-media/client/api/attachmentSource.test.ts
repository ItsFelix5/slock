import { describe, expect, test } from "bun:test";
import {
  attachmentHref,
  attachmentSource,
  bareImageTitle,
} from "../../../../../packages/plugins/src/message-media/client/api/attachmentSource";

describe("attachment source", () => {
  test("names the service, then the host", () => {
    expect(attachmentSource({ fromUrl: "https://www.a.test/x", serviceName: "A" })).toBe("A");
    expect(attachmentSource({ fromUrl: "https://www.a.test/x" })).toBe("a.test");
    expect(attachmentSource({ titleLink: "https://a.test" })).toBeUndefined();
  });

  test("links decode entities and drop unsafe schemes", () => {
    expect(attachmentHref({ titleLink: "https://a.test/?a=1&amp;b=2" })).toBe(
      "https://a.test/?a=1&b=2",
    );
    expect(attachmentHref({ titleLink: "javascript:alert(1)" })).toBeUndefined();
  });
});

describe("bareImageTitle", () => {
  const gif = "https://a.test/cat.gif";
  const png = "https://a.test/cat.png";

  test("linked images lose the card", () => {
    expect(bareImageTitle({ fromUrl: gif, imageUrl: gif, title: "Cat" })).toBe("GIF");
    expect(bareImageTitle({ fromUrl: png, imageUrl: png })).toBe("a.test");
  });

  test("an app message keeps its text next to a GIF", () => {
    expect(bareImageTitle({ imageUrl: gif, text: "Build passed" })).toBeUndefined();
  });

  test("pages and videos keep the card", () => {
    expect(bareImageTitle({ fromUrl: png, imageUrl: png, title: "Page" })).toBeUndefined();
    expect(bareImageTitle({ embedUrl: "https://v.test", imageUrl: png })).toBeUndefined();
  });
});
