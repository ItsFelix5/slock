import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { setHost, solidReactive } from "@slock/core/solid";
import { mapAttachment } from "@slock/slack";
import type { RawAttachment } from "@slock/types";
import { render } from "@solidjs/web";
import { createSignal, flush } from "solid-js";
import type { LinkPreview } from "../../../../../packages/plugins/src/composer/client/lib/linkPreviews";
import {
  createPendingFileState,
  createPendingFilesStore,
} from "../../../../../packages/plugins/src/composer/client/lib/pendingFiles";
import ComposerCards from "../../../../../packages/plugins/src/composer/client/views/attachments/ComposerCards";
import { createFakeEnv } from "../../../../support/core";
import { composerServices } from "../composerServices";

const TYPED = "https://typed.example/page";
const PERMALINK = "https://team.slack.com/archives/C1/p1700000000000100";

let dispose = () => {};
let focused = 0;
let root: HTMLDivElement;

beforeEach(async () => {
  const host = createHost({ env: createFakeEnv(), reactive: solidReactive });
  setHost(host);
  await host.register(...composerServices({ failNext: false, sent: [] }));
  focused = 0;
  root = document.createElement("div");
  document.body.append(root);
});

afterEach(() => {
  dispose();
  root.remove();
});

function mount(opts: { files?: File[]; links?: RawAttachment[] }) {
  const [previews, setPreviews] = createSignal<LinkPreview[]>(
    (opts.links ?? []).map((raw) => ({ attachment: mapAttachment(raw), url: TYPED })),
  );
  const store = createPendingFilesStore();
  store.set("draft", opts.files ?? []);
  dispose = render(() => {
    const pendingFiles = createPendingFileState({
      attached: () => 0,
      disabled: () => false,
      draftKey: () => "draft",
      feedbackKey: () => "draft",
      store,
    });
    return (
      <ComposerCards
        disabled={false}
        existingFiles={[]}
        focusEditor={() => {
          focused++;
        }}
        inlineKeys={new Set()}
        onInline={() => {}}
        onRemoveExisting={() => {}}
        onRemovePreview={(gone) => setPreviews((all) => all.filter((one) => one !== gone))}
        pendingFiles={pendingFiles}
        previews={previews()}
        root={() => root}
      />
    );
  }, root);
  flush();
}

const href = () => root.querySelector("a")?.getAttribute("href");

describe("composer cards", () => {
  test("a page Slack returned without a url opens the typed link", () => {
    mount({ links: [{ text: "About", title: "Page" }] });
    expect(href()).toBe(TYPED);
    expect(root.querySelector("a")?.textContent).toContain("Page");
  });

  test("a shared message opens its permalink and shows who wrote it where", () => {
    mount({
      links: [
        {
          author_name: "ann",
          channel_id: "C2",
          from_url: PERMALINK,
          is_msg_unfurl: true,
          text: "ship it",
          ts: "1700000000.000100",
        },
      ],
    });
    expect(href()).toBe(PERMALINK);
    const text = root.querySelector("a")?.textContent;
    for (const part of ["ann", "dev", "ship it"]) expect(text).toContain(part);
  });

  test("a card holds no nested links", () => {
    mount({ links: [{ from_url: TYPED, text: "see <https://other.example|this>", title: "T" }] });
    expect(root.querySelectorAll("a")).toHaveLength(1);
  });

  test("removing a card returns focus to the editor", () => {
    mount({ links: [{ title: "Page" }] });
    root.querySelector("button")?.click();
    flush();
    expect(root.querySelector("a")).toBeNull();
    expect(focused).toBe(1);
  });

  test("a local file shows its kind and size", () => {
    mount({ files: [new File(["x".repeat(2048)], "report.pdf", { type: "application/pdf" })] });
    expect(root.textContent).toContain("report.pdf");
    expect(root.textContent).toContain("PDF · 2.0 KB");
  });
});
