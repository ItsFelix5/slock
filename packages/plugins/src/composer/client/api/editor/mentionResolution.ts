import { service } from "@slock/core/solid";
import { isChannelId, isUserId } from "@slock/slack";
import type { TextEditor } from "@slock/ui/editor/prose";
import { createEffect, createSignal } from "solid-js";
import { type MentionValue, mentionValue } from "../../lib/embedValues";

const usersStore = service("users");
const channelsStore = service("channels");

type ResolvableKind = Extract<MentionValue["kind"], "channel" | "user">;

interface Pending {
  id: string;
  kind: ResolvableKind;
}

function knownName({ id, kind }: Pending): string | undefined {
  if (kind === "user") return isUserId(id) ? usersStore.userById(id)?.name : undefined;
  return isChannelId(id) ? channelsStore.channelById(id)?.name : undefined;
}

export function useMentionResolution(
  getEditor: () => TextEditor | undefined,
): (id: string, kind?: ResolvableKind) => void {
  const [pending, setPending] = createSignal<Pending[]>([]);

  createEffect(
    () => ({
      entries: pending().map((item) => ({ item, name: knownName(item) })),
      editor: getEditor(),
    }),
    ({ editor, entries }) => {
      const resolved = entries.flatMap(({ item, name }) => (name ? [{ item, name }] : []));
      if (!editor || resolved.length === 0) return;
      editor.mapEmbeds("mention", (value) => {
        const mention = mentionValue(value);
        const match = resolved.find(
          ({ item }) => item.kind === mention?.kind && item.id === mention.id,
        );
        return mention && match && mention.name === match.item.id
          ? { ...mention, name: match.name }
          : value;
      });
      setPending((items) => items.filter((other) => !resolved.some(({ item }) => item === other)));
    },
  );

  return (id, kind = "user") =>
    setPending((items) =>
      items.some((item) => item.id === id && item.kind === kind) ? items : [...items, { id, kind }],
    );
}
