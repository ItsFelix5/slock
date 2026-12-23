import { safeUrl } from "@slock/blockkit";
import { narrowByType } from "@slock/core";
import type { ActionsBlock, Block, BlockElement, ButtonElement } from "@slock/types";
import type { LinkButton } from "./deltaLines";
import type { InsertOp } from "./lineBlocks";

const MAX_BUTTONS = 25;
const MAX_LABEL = 75;

export function linkButtonsBlock(buttons: readonly LinkButton[]): Block | undefined {
  const elements = buttons.flatMap(({ text, url }): ButtonElement[] => {
    const safe = safeUrl(url);
    if (!safe) return [];
    const label = text.trim() || safe;
    return [
      {
        text: { emoji: true, text: label.slice(0, MAX_LABEL), type: "plain_text" },
        type: "button",
        url: safe,
      },
    ];
  });
  if (!elements.length) return;
  return {
    elements: elements
      .slice(0, MAX_BUTTONS)
      .map((element, index) => ({ ...element, action_id: `link_${index}` })),
    type: "actions",
  };
}

export function loadLinkButtons(block: Block): InsertOp[] | undefined {
  const actions = narrowByType<Block, ActionsBlock>(block, "actions");
  if (!actions) return;
  const buttons = actions.elements.flatMap((el) => {
    const button = narrowByType<BlockElement, ButtonElement>(el, "button");
    return button?.url ? [{ text: button.text.text, url: button.url }] : [];
  });
  if (!buttons.length || buttons.length !== actions.elements.length) return;
  return [
    ...buttons.flatMap(({ text, url }, index) => [
      ...(index ? [{ insert: " " }] : []),
      { attributes: { link: url, link_button: true }, insert: text },
    ]),
    { insert: "\n" },
  ];
}
