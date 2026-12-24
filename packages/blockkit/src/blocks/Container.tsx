import type { Block, ContainerBlock } from "@slock/types";
import { Icon } from "@slock/ui";
import type { JSX } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import BkText from "../BkText";
import ImageElement from "../elements/ImageElement";
import InlineAction from "../InlineAction";
import RichText from "./RichText";
import "./Container.css";

export default function Container(props: {
  block: ContainerBlock;
  render: (block: Block) => JSX.Element;
}) {
  const childBlocks = () => props.block.child_blocks ?? [];
  const hasHeading = () =>
    !!(
      props.block.title ||
      props.block.rich_text_title ||
      props.block.subtitle ||
      props.block.icon
    );
  const [collapsed, setCollapsed] = createSignal(
    () => hasHeading() && !!props.block.is_collapsible && !!props.block.default_collapsed,
  );

  const heading = () => (
    <>
      <Show when={props.block.icon}>{(icon) => <ImageElement el={icon()} icon />}</Show>
      <div class="bk-container-heading-text grow">
        <Show
          fallback={
            <Show when={props.block.title}>
              <div class="bk-container-title">
                <BkText text={props.block.title} />
              </div>
            </Show>
          }
          when={props.block.rich_text_title}
        >
          {(title) => (
            <div class="bk-container-title">
              <RichText block={title()} />
            </div>
          )}
        </Show>
        <Show when={props.block.subtitle}>
          <div class="bk-container-subtitle">
            <BkText text={props.block.subtitle} />
          </div>
        </Show>
      </div>
      <Show when={props.block.is_collapsible}>
        <Icon
          class={collapsed() ? "bk-container-caret collapsed" : "bk-container-caret"}
          name="caret-down"
          size={12}
        />
      </Show>
    </>
  );

  return (
    <section class={["bk-container", `bk-container--${props.block.width ?? "standard"}`]}>
      <Show when={hasHeading()}>
        <Show
          fallback={
            <div
              class={[
                "bk-container-heading",
                {
                  "bk-container-heading--divided": !!props.block.has_header_divider,
                },
              ]}
            >
              {heading()}
            </div>
          }
          when={props.block.is_collapsible}
        >
          <InlineAction
            class="bk-container-heading bk-container-heading--collapsible"
            onActivate={() => {
              setCollapsed((v) => !v);
            }}
          >
            {heading()}
          </InlineAction>
        </Show>
      </Show>
      <Show when={!collapsed()}>
        <div class="bk-container-body flex-col gap-sm">
          <For each={childBlocks()}>{props.render}</For>
        </div>
      </Show>
    </section>
  );
}
