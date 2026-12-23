import type { DeltaLine } from "./deltaLines";
import { MENTION_PREFIX } from "./embedValues";

export function headerPlainText(line: DeltaLine): string {
  return line.segments
    .map((segment) => {
      const { embed } = segment;
      if (embed?.mention) {
        const { kind, id, name } = embed.mention;
        if (kind !== "special") return `${MENTION_PREFIX[kind]}${name}`;
        return id === "channel" || id === "here" ? `@${id}` : "";
      }
      if (embed?.emoji) return `:${embed.emoji}:`;
      if (embed?.date) return embed.date.fallback ?? "";
      return segment.text;
    })
    .join("");
}
