import { inside, listNavigationIndex, useNavigationShortcuts, useShortcut } from "@slock/ui";

export function useCardShortcuts(deps: {
  cards: () => HTMLElement | undefined;
  enabled: () => boolean;
  root: () => HTMLElement | undefined;
}) {
  const controls = () => [
    ...(deps.cards()?.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)") ?? []),
  ];
  useShortcut({
    allowInInputs: true,
    combo: { alt: true, key: "a", mod: true },
    enabled: deps.enabled,
    group: "Message box",
    handler: () => controls()[0]?.focus(),
    id: "composer.focusAttachments",
    label: "Go to attachments",
    scope: "composer",
    target: inside(deps.root),
  });
  useNavigationShortcuts({
    allowInInputs: false,
    directions: ["left", "right"],
    enabled: deps.enabled,
    move: (direction) => {
      const items = controls();
      const current = items.findIndex((item) => item.matches(":focus"));
      const next = listNavigationIndex(
        direction === "right" ? "down" : "up",
        current,
        items.length,
      );
      if (next !== undefined) items[next]?.focus();
    },
    root: deps.cards,
  });
}
