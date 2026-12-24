import { Plugin } from "prosemirror-state";

export function placeholderPlugin(): Plugin {
  return new Plugin({
    props: {
      attributes: ({ doc }): Record<string, string> =>
        doc.childCount === 1 && doc.firstChild?.type.name === "line" && doc.content.size === 2
          ? { class: "is-blank" }
          : {},
    },
  });
}
