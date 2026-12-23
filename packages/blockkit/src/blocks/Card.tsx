import type { BlockElement, CardBlock, CarouselBlock } from "@slock/types";
import { For, Show } from "solid-js";
import BkText from "../BkText";
import type { BlockActionContext } from "../BlockKit";
import ElementRenderer from "../elements/ElementRenderer";
import ImageElement from "../elements/ImageElement";
import { SlackIcon } from "./SlackIcon";
import "./Card.css";

export function Card(props: { block: CardBlock; context?: BlockActionContext }) {
  return (
    <article class="bk-card">
      <Show when={props.block.hero_image}>
        {(heroImage) => <ImageElement el={heroImage()} hero />}
      </Show>
      <div class="bk-card-content">
        <Show
          when={
            props.block.icon || props.block.slack_icon || props.block.title || props.block.subtitle
          }
        >
          <div class="bk-card-heading flex-align-center gap-sm">
            <Show
              fallback={
                <Show when={props.block.icon}>{(icon) => <ImageElement el={icon()} icon />}</Show>
              }
              when={props.block.slack_icon}
            >
              {(slackIcon) => (
                <span class="bk-card-slack-icon flex-center">
                  <SlackIcon name={slackIcon().name} />
                </span>
              )}
            </Show>
            <div>
              <Show when={props.block.title}>
                <div class="bk-card-title">
                  <BkText text={props.block.title} />
                </div>
              </Show>
              <Show when={props.block.subtitle}>
                <div class="text-muted text-sm">
                  <BkText text={props.block.subtitle} />
                </div>
              </Show>
            </div>
          </div>
        </Show>
        <Show when={props.block.body}>
          <div class="bk-card-body">
            <BkText text={props.block.body} />
          </div>
        </Show>
        <Show when={props.block.subtext}>
          <div class="bk-card-subtext text-muted text-sm">
            <BkText text={props.block.subtext} />
          </div>
        </Show>
        <Show when={props.block.actions?.length}>
          <div class="bk-card-actions">
            <For each={orderedActions(props.block.actions)}>
              {(el) => (
                <ElementRenderer blockId={props.block.block_id} context={props.context} el={el} />
              )}
            </For>
          </div>
        </Show>
      </div>
    </article>
  );
}

const MAX_CARD_ACTIONS = 3;
const MAX_CAROUSEL_CARDS = 10;

function actionRank(el: BlockElement) {
  if (el.type !== "button") return 1;
  if (el.style === "danger") return 0;
  return el.style === "primary" ? 2 : 1;
}

function orderedActions(actions: BlockElement[] | undefined) {
  return (actions ?? [])
    .slice(0, MAX_CARD_ACTIONS)
    .toSorted((a, b) => actionRank(a) - actionRank(b));
}

function scrollByCard(event: KeyboardEvent & { currentTarget: HTMLDivElement }) {
  const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
  if (!direction || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const { target } = event;
  if (target instanceof HTMLElement && target.matches("input, textarea, select")) return;
  const carousel = event.currentTarget;
  const card = carousel.firstElementChild;
  if (!card) return;
  event.preventDefault();
  event.stopPropagation();
  const gap = Number.parseFloat(getComputedStyle(carousel).columnGap) || 0;
  carousel.scrollBy({ left: direction * (card.getBoundingClientRect().width + gap) });
}

export function Carousel(props: { block: CarouselBlock; context?: BlockActionContext }) {
  return (
    <div class="bk-carousel" onKeyDown={scrollByCard} tabindex={0}>
      <For each={props.block.elements.slice(0, MAX_CAROUSEL_CARDS)}>
        {(card) => <Card block={card} context={props.context} />}
      </For>
    </div>
  );
}
