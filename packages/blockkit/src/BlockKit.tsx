import { defined, narrowByType } from "@slock/core";
import { Isolated } from "@slock/core/solid";
import type {
  ActionsBlock,
  AlertBlock,
  Block,
  CardBlock,
  CarouselBlock,
  ChannelId,
  ContainerBlock,
  ContextActionsBlock,
  ContextBlock,
  DataVisualizationBlock,
  FileBlock,
  HeaderBlock,
  ImageBlock,
  InputBlock,
  LayoutBlock,
  MarkdownBlock,
  PlanBlock,
  RichTextBlock,
  SectionBlock,
  TableBlock,
  TaskCardBlock,
  Ts,
  VideoBlock,
} from "@slock/types";
import type { JSX } from "@solidjs/web";
import { For, Show } from "solid-js";
import Mrkdwn from "./mrkdwn/mrkdwn";
import "./BlockKit.css";
import { dynamic } from "@solidjs/web";
import type { ViewState } from "./actions/viewState";
import Alert from "./blocks/Alert";
import { Card, Carousel } from "./blocks/Card";
import Container from "./blocks/Container";
import Context from "./blocks/Context";
import { DataTable } from "./blocks/DataTable";
import { DataVisualization } from "./blocks/DataVisualization";
import Image from "./blocks/Image";
import Input from "./blocks/Input";
import Layout from "./blocks/Layout";
import RichText from "./blocks/RichText";
import Section from "./blocks/Section";
import { Table } from "./blocks/Table";
import { Plan, TaskCard } from "./blocks/TaskCard";
import Video from "./blocks/Video";
import { withChecklistItem } from "./checklist";
import { ChecklistContext } from "./context";
import ElementRenderer from "./elements/ElementRenderer";
import EmojiText from "./emoji/EmojiText";
import Unsupported from "./Unsupported";

export interface BlockActionContext {
  attachmentId?: number;
  botId?: string;
  botTeamId?: string;
  botUserId?: string;
  channelId?: ChannelId;
  isEphemeral?: boolean;
  messageTs?: Ts;
  threadTs?: Ts;
  view?: {
    blocks: () => Block[];
    errors: () => Record<string, string>;
    id: string;
    state: ViewState;
  };
}

function Divider() {
  return <hr class="bk-divider" />;
}

function Header(props: { block: HeaderBlock }) {
  const Heading = dynamic(() => `h${props.block.level ?? 1}` as const);
  return (
    <Heading class="bk-header">
      <EmojiText text={props.block.text.text} />
    </Heading>
  );
}

function File(props: { block: FileBlock }) {
  return (
    <div class="bk-file" title={props.block.external_id}>
      Remote file shared from Slack
    </div>
  );
}

function Markdown(props: { block: MarkdownBlock }) {
  return (
    <div class="bk-markdown">
      <Mrkdwn text={props.block.text} />
    </div>
  );
}

function Actions(props: { block: ActionsBlock; context?: BlockActionContext }) {
  return (
    <div class="bk-actions">
      <For each={props.block.elements}>
        {(el) => <ElementRenderer blockId={props.block.block_id} context={props.context} el={el} />}
      </For>
    </div>
  );
}

type BlockViewProps = { block: Block; context?: BlockActionContext; trailing?: JSX.Element };

function BlockView(props: BlockViewProps) {
  return (
    <Isolated fallback={<div class="bk-unsupported">Can't show this block</div>} name="block">
      <BlockSwitch {...props} />
    </Isolated>
  );
}

type BlockRenderer = (props: BlockViewProps) => JSX.Element;

const blockOf = <T extends Block>(props: BlockViewProps, type: T["type"]) =>
  defined(narrowByType<Block, T>(props.block, type));

const BLOCK_RENDERERS = new Map<string, BlockRenderer>([
  [
    "section",
    (props) => <Section block={blockOf<SectionBlock>(props, "section")} context={props.context} />,
  ],
  ["divider", () => <Divider />],
  ["header", (props) => <Header block={blockOf<HeaderBlock>(props, "header")} />],
  ["context", (props) => <Context block={blockOf<ContextBlock>(props, "context")} />],
  ["image", (props) => <Image block={blockOf<ImageBlock>(props, "image")} />],
  [
    "actions",
    (props) => <Actions block={blockOf<ActionsBlock>(props, "actions")} context={props.context} />,
  ],
  [
    "input",
    (props) => <Input block={blockOf<InputBlock>(props, "input")} context={props.context} />,
  ],
  [
    "rich_text",
    (props) => (
      <RichText block={blockOf<RichTextBlock>(props, "rich_text")} trailing={props.trailing} />
    ),
  ],
  ["markdown", (props) => <Markdown block={blockOf<MarkdownBlock>(props, "markdown")} />],
  ["file", (props) => <File block={blockOf<FileBlock>(props, "file")} />],
  ["video", (props) => <Video block={blockOf<VideoBlock>(props, "video")} />],
  ["card", (props) => <Card block={blockOf<CardBlock>(props, "card")} context={props.context} />],
  [
    "carousel",
    (props) => (
      <Carousel block={blockOf<CarouselBlock>(props, "carousel")} context={props.context} />
    ),
  ],
  [
    "container",
    (props) => (
      <Container
        block={blockOf<ContainerBlock>(props, "container")}
        render={(inner) => <BlockView block={inner} context={props.context} />}
      />
    ),
  ],
  [
    "layout",
    (props) => (
      <Layout
        block={blockOf<LayoutBlock>(props, "layout")}
        render={(inner) => <BlockView block={inner} context={props.context} />}
      />
    ),
  ],
  [
    "context_actions",
    (props) => (
      <Actions
        block={{ ...blockOf<ContextActionsBlock>(props, "context_actions"), type: "actions" }}
        context={props.context}
      />
    ),
  ],
  [
    "table",
    (props) => <Table block={blockOf<TableBlock>(props, "table")} context={props.context} />,
  ],
  [
    "data_table",
    (props) => (
      <DataTable block={blockOf<TableBlock>(props, "data_table")} context={props.context} />
    ),
  ],
  [
    "data_visualization",
    (props) => (
      <DataVisualization block={blockOf<DataVisualizationBlock>(props, "data_visualization")} />
    ),
  ],
  ["task_card", (props) => <TaskCard block={blockOf<TaskCardBlock>(props, "task_card")} />],
  ["plan", (props) => <Plan block={blockOf<PlanBlock>(props, "plan")} />],
  ["alert", (props) => <Alert block={blockOf<AlertBlock>(props, "alert")} />],
]);

const unsupportedBlock: BlockRenderer = (props) => (
  <Unsupported kind="block" type={props.block.type} />
);

function BlockSwitch(props: BlockViewProps) {
  const Renderer = dynamic(() => BLOCK_RENDERERS.get(props.block.type) ?? unsupportedBlock);
  return <Renderer block={props.block} context={props.context} trailing={props.trailing} />;
}

export default function BlockKit(props: {
  blocks: Block[];
  context?: BlockActionContext;
  inert?: boolean;
  onBlocksChange?: (blocks: Block[]) => Promise<boolean>;
  trailing?: JSX.Element;
}) {
  const checklist = () => {
    const save = props.onBlocksChange;
    if (!save) return null;
    return {
      toggle: (blockId: string, listIndex: number, itemIndex: number, checked: boolean) =>
        save(withChecklistItem(props.blocks, blockId, listIndex, itemIndex, checked)),
    };
  };

  const canPlaceTrailingInline = () => {
    const lastBlock = props.blocks.at(-1);
    if (!lastBlock) return false;
    const richText = narrowByType<Block, RichTextBlock>(lastBlock, "rich_text");
    return richText?.elements.at(-1)?.type === "rich_text_section";
  };

  return (
    <>
      <ChecklistContext value={checklist()}>
        <div class="bk-root flex-col gap-sm" inert={props.inert}>
          <For each={props.blocks}>
            {(b, index) => (
              <BlockView
                block={b}
                context={props.context}
                trailing={
                  index() === props.blocks.length - 1 && canPlaceTrailingInline()
                    ? props.trailing
                    : undefined
                }
              />
            )}
          </For>
        </div>
      </ChecklistContext>
      <Show when={props.trailing && !canPlaceTrailingInline()}>{props.trailing}</Show>
    </>
  );
}
