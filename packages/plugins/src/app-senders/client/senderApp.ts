import { resolveBotProfileUserId } from "@slock/plugins/messages/client/api/messageAuthor";
import { ifPresent, parseUserId } from "@slock/slack";
import type { Block, Message, User, UserId } from "@slock/types";

const ID_SEPARATOR = /[\s,]+/;
const FOOTER = /^\*Sent using\*\s+<@([UW][A-Z0-9]+)>$/;

export type SenderApp = {
  footerBlocks: number;
  profileId: UserId | undefined;
  trusted: boolean;
};

export function trustedIdsOf(read: () => string): () => Set<string> {
  let source = "";
  let ids = new Set<string>();
  return () => {
    const value = read();
    if (value !== source) {
      source = value;
      ids = new Set(value.split(ID_SEPARATOR).filter(Boolean));
    }
    return ids;
  };
}

type ContextBlock = Extract<Block, { type: "context" }>;

const isContext = (block: Block | undefined): block is ContextBlock => block?.type === "context";

function footerClaim(blocks: Block[] | undefined): UserId | undefined {
  const last = blocks?.at(-1);
  if (!isContext(last) || last.elements.length !== 1) return;
  const [element] = last.elements;
  return element && "text" in element
    ? ifPresent(parseUserId, FOOTER.exec(element.text.trim())?.[1])
    : undefined;
}

export function senderApp(
  msg: Message,
  blocks: Block[] | undefined,
  userById: (id: UserId) => User | undefined,
  trusted: Set<string>,
): SenderApp | undefined {
  const claim = footerClaim(blocks);
  const verifiedClaim =
    claim && !msg.botId && msg.appId && userById(claim)?.appId === msg.appId ? claim : undefined;
  const profileId = resolveBotProfileUserId(msg) ?? verifiedClaim;
  const author = msg.userId ? userById(msg.userId) : undefined;
  if (!(msg.botName || profileId || author?.isBot)) return;
  return {
    footerBlocks: verifiedClaim ? 1 : 0,
    profileId,
    trusted: [msg.botId, profileId].some((id) => !!id && trusted.has(id)),
  };
}
