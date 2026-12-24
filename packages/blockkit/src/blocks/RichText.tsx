import { logUnknown } from "@slock/core";
import { isRichTextSubBlock } from "@slock/slack";
import type {
  RichTextBlock,
  RichTextHeader,
  RichTextInlineElement,
  RichTextList,
  RichTextSection,
  RichTextSubBlock,
} from "@slock/types";
import type { JSX } from "@solidjs/web";
import { dynamic } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import { useChecklist } from "../context";
import "@slock/ui/tag/tag.css";
import RichTextInline from "./RichTextInline";
import "./RichText.css";
import "../mrkdwn/mrkdwn.css";
import "../mrkdwn/mrkdwnTokens.css";

function RichTextSectionView(props: { section: RichTextSection; trailing?: JSX.Element }) {
  return (
    <div class="bk-rt-section">
      <RichTextInline elements={props.section.elements} />
      {props.trailing}
    </div>
  );
}

function RichTextHeaderView(props: { header: RichTextHeader }) {
  const Heading = dynamic(() => `h${props.header.level ?? 1}` as const);
  return (
    <Heading class="bk-header">
      <RichTextInline elements={props.header.elements} />
    </Heading>
  );
}

const ORDERED_MARKERS = ["decimal", "lower-alpha", "lower-roman"];
const BULLET_MARKERS = ["disc", "circle", "square"];
const LIST_INDENT_PX = 28;

type ChecklistTarget = { blockId?: string; listIndex: number };

function ChecklistItem(props: {
  item: RichTextSection;
  itemIndex: number;
  target: ChecklistTarget;
}) {
  const control = useChecklist();
  const [pending, setPending] = createSignal<boolean>();
  const checked = () => pending() ?? !!props.item.checked;
  const toggle = async (next: boolean) => {
    const { blockId, listIndex } = props.target;
    if (!(control && blockId)) return;
    setPending(next);
    await control.toggle(blockId, listIndex, props.itemIndex, next);
    setPending(undefined);
  };
  return (
    <li class="bk-rt-check-item">
      <input
        checked={checked()}
        class="choice-input"
        disabled={!(control && props.target.blockId)}
        onChange={(event) => void toggle(event.currentTarget.checked)}
        type="checkbox"
      />
      <span class="bk-rt-check-text">
        <RichTextInline elements={props.item.elements} />
      </span>
    </li>
  );
}

function RichTextListView(props: { list: RichTextList; target: ChecklistTarget }) {
  const ordered = () => props.list.style === "ordered";
  const indent = () => props.list.indent ?? 0;
  const markers = () => (ordered() ? ORDERED_MARKERS : BULLET_MARKERS);
  const List = dynamic(() => (ordered() ? "ol" : "ul"));
  return (
    <List
      class={["bk-rt-list", { "quote-bar": !!props.list.border }]}
      data-indent={indent()}
      start={ordered() ? (props.list.offset ?? 0) + 1 : undefined}
      style={{
        "list-style-type": props.list.checklist ? "none" : markers()[indent() % markers().length],
        "padding-left": `${(props.list.checklist ? indent() : indent() + 1) * LIST_INDENT_PX}px`,
      }}
    >
      <For each={props.list.elements}>
        {(item, itemIndex) => (
          <Show
            fallback={
              <li>
                <RichTextInline elements={item.elements} />
              </li>
            }
            when={props.list.checklist}
          >
            <ChecklistItem item={item} itemIndex={itemIndex()} target={props.target} />
          </Show>
        )}
      </For>
    </List>
  );
}

function SubBlockView(props: {
  sub: RichTextSubBlock;
  target?: ChecklistTarget;
  trailing?: JSX.Element;
}) {
  const { sub } = props;
  switch (sub.type) {
    case "rich_text_section":
      return <RichTextSectionView section={sub} trailing={props.trailing} />;
    case "rich_text_header":
      return <RichTextHeaderView header={sub} />;
    case "rich_text_quote":
      return (
        <blockquote class="bk-quote quote-bar">
          <QuoteContent elements={sub.elements} />
        </blockquote>
      );
    case "rich_text_preformatted":
      return (
        <pre class="bk-codeblock">
          <RichTextInline elements={sub.elements} />
        </pre>
      );
    case "rich_text_divider":
      return <hr class="bk-divider" />;
    case "rich_text_list":
      return <RichTextListView list={sub} target={props.target ?? { listIndex: -1 }} />;
    default:
      logUnknown("rich text block", sub satisfies never);
      return null;
  }
}

function QuoteContent(props: { elements: (RichTextInlineElement | RichTextSubBlock)[] }) {
  const nodes: JSX.Element[] = [];
  let run: RichTextInlineElement[] = [];
  const flushRun = () => {
    if (run.length === 0) return;
    nodes.push(<RichTextInline elements={run} />);
    run = [];
  };
  for (const el of props.elements) {
    if (isRichTextSubBlock(el)) {
      flushRun();
      nodes.push(<SubBlockView sub={el} />);
    } else {
      run.push(el);
    }
  }
  flushRun();
  return <>{nodes}</>;
}

export default function RichText(props: { block: RichTextBlock; trailing?: JSX.Element }) {
  return (
    <div class="bk-rich-text">
      <For each={props.block.elements}>
        {(sub: RichTextSubBlock, index) => (
          <SubBlockView
            sub={sub}
            target={{ blockId: props.block.block_id, listIndex: index() }}
            trailing={index() === props.block.elements.length - 1 ? props.trailing : undefined}
          />
        )}
      </For>
    </div>
  );
}
