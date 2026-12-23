import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHost, type PluginDef } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import type { Services } from "@slock/core/types";
import { mapAttachment } from "@slock/slack";
import { mapMessage } from "@slock/slack/client";
import type { RawAttachment } from "@slock/types";
import { render } from "@solidjs/web";
import { flush } from "solid-js";
import MessageAttachmentList from "../../../../../packages/plugins/src/message-media/client/api/MessageAttachmentList";
import { createFakeEnv, partialService } from "../../../../support/core";
import { ch } from "../../../../support/slack";
import { composerServices } from "../../../composer/client/composerServices";

const PERMALINK = "https://team.slack.com/archives/C1/p1700000000000100";

let dispose = () => {};
let root: HTMLDivElement;

const provide = <K extends keyof Services>(id: K, service: Services[K]): PluginDef => ({
  id,
  setup: (ctx) => ctx.provide(id, service),
});

beforeEach(async () => {
  const host = createHost({ env: createFakeEnv(), reactive: solidReactive });
  setHost(host);
  await host.register(
    ...composerServices({ failNext: false, sent: [] }),
    provide(
      "dms",
      partialService<Services["dms"]>({
        conversationKind: () => "channel",
        dmById: () => undefined,
      }),
    ),
    provide("conversations", partialService<Services["conversations"]>({})),
  );
  root = document.createElement("div");
  document.body.append(root);
});

afterEach(() => {
  dispose();
  root.remove();
});

function mount(raw: RawAttachment) {
  dispose = render(
    () => (
      <MessageAttachmentList
        attachments={[mapAttachment(raw)]}
        channelId={ch("C1")}
        msg={mapMessage({ ts: "1700000000.000100" })}
      />
    ),
    root,
  );
  flush();
}

const linkTo = (text: string) =>
  [...root.querySelectorAll("a")].find((link) => link.textContent === text)?.getAttribute("href");

describe("sent attachments", () => {
  test("a page links its title and source and keeps its small image beside the text", () => {
    const url = "https://www.a.test/page";
    mount({ from_url: url, text: "About", thumb_url: "https://a.test/t.png", title: "Page" });
    expect(linkTo("Page")).toBe(url);
    expect(linkTo("a.test")).toBe(url);
    expect(root.querySelectorAll(".attachment-thumb img")).toHaveLength(1);
    expect(root.querySelectorAll("img")).toHaveLength(1);
  });

  test("a large image sits below the text", () => {
    mount({ from_url: "https://a.test", image_url: "https://a.test/i.png", title: "Page" });
    expect(root.querySelector(".attachment-thumb")).toBeNull();
    expect(root.querySelectorAll("img")).toHaveLength(1);
  });

  test("a shared message without a channel can still be opened", () => {
    mount({ author_name: "ann", from_url: PERMALINK, is_msg_unfurl: true, text: "hi" });
    expect(linkTo("View message")).toBe(PERMALINK);
  });

  test("a shared reply says so", () => {
    const url = `${PERMALINK}?thread_ts=1600000000.000100&cid=C1`;
    mount({ author_name: "ann", channel_id: "C1", from_url: url, is_msg_unfurl: true });
    expect(linkTo("View reply")).toBe(url);
    expect(linkTo("general")).toBe("/C1");
  });

  test("only app colors draw a stripe", () => {
    mount({ color: "ff0000", text: "Build failed" });
    expect(root.querySelector(".attachment-card-colored")).not.toBeNull();
  });
});
