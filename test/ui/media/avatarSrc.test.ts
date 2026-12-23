import { describe, expect, test } from "bun:test";
import { avatarSrc } from "../../../packages/ui/src/media/mediaSrc";

const url = "https://ca.slack-edge.com/E1-U1-abc123-192";
const proxied = (value: string) => `/api/assets?url=${encodeURIComponent(value)}`;

describe("avatarSrc", () => {
  test("requests the 72 px variant by default", () => {
    expect(avatarSrc(url, false)).toBe(proxied("https://ca.slack-edge.com/E1-U1-abc123-72"));
  });

  test("keeps the full size when asked", () => {
    expect(avatarSrc(url, true)).toBe(proxied(url));
  });

  test("leaves other urls alone", () => {
    const other = "https://avatars.slack-edge.com/2024_192.png";
    expect(avatarSrc(other, false)).toBe(proxied(other));
    expect(avatarSrc(undefined, false)).toBeUndefined();
  });
});
