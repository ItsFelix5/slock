import { parseChannelId } from "@slock/slack";
import type { ChannelId } from "@slock/types";
import { Icon } from "@slock/ui";
import { createSignal, onSettled, Show } from "solid-js";
import UnreadEdgeContent from "./UnreadEdgeContent";
import "./SidebarUnreadEdgeIndicator.css";

type Edge = { ids: ChannelId[]; mention: boolean };
type Edges = { above?: Edge; below?: Edge };

function unreadRows(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(".sidebar-row.unread")];
}

function isMention(row: HTMLElement): boolean {
  return row.querySelector(".sidebar-badge") !== null;
}

function edgeOf(nearestFirst: HTMLElement[]): Edge | undefined {
  if (!nearestFirst.length) return;
  const ids = nearestFirst.flatMap((row) =>
    row.dataset.channelId ? [parseChannelId(row.dataset.channelId)] : [],
  );
  return { ids, mention: nearestFirst.some(isMention) };
}

function EdgePill(props: { class: string; edge: Edge; onClick: () => void; up: boolean }) {
  return (
    <button
      class={["sidebar-unread-edge", props.class, { mention: props.edge.mention }]}
      onClick={props.onClick}
      type="button"
    >
      <Icon name={props.up ? "caret-up-filled" : "caret-down-filled"} size={12} />
      <UnreadEdgeContent ids={props.edge.ids} />
    </button>
  );
}

export default function SidebarUnreadEdgeIndicator(props: {
  containerRef: () => HTMLDivElement | undefined;
}) {
  const [edges, setEdges] = createSignal<Edges>({});

  function aboveAndBelow(container: HTMLElement) {
    const bounds = container.getBoundingClientRect();
    const rows = unreadRows(container);
    return {
      above: rows.filter((row) => row.getBoundingClientRect().bottom <= bounds.top),
      below: rows.filter((row) => row.getBoundingClientRect().top >= bounds.bottom),
    };
  }

  function recompute() {
    const container = props.containerRef();
    if (!container) return;
    const { above, below } = aboveAndBelow(container);
    setEdges({ above: edgeOf(above.toReversed()), below: edgeOf(below) });
  }

  function scrollToward(direction: -1 | 1) {
    const container = props.containerRef();
    if (!container) return;
    const { above, below } = aboveAndBelow(container);
    (direction === -1 ? above.at(-1) : below[0])?.scrollIntoView({ block: "center" });
  }

  let recomputeRaf = 0;
  function scheduleRecompute() {
    if (recomputeRaf) return;
    recomputeRaf = requestAnimationFrame(() => {
      recomputeRaf = 0;
      recompute();
    });
  }

  onSettled(() => {
    const container = props.containerRef();
    if (!container) return;
    recompute();
    container.addEventListener("scroll", scheduleRecompute, { passive: true });
    window.addEventListener("resize", scheduleRecompute);
    const mutationObserver = new MutationObserver(scheduleRecompute);
    mutationObserver.observe(container, {
      attributeFilter: ["class"],
      attributes: true,
      childList: true,
      subtree: true,
    });
    return () => {
      container.removeEventListener("scroll", scheduleRecompute);
      window.removeEventListener("resize", scheduleRecompute);
      mutationObserver.disconnect();
      if (recomputeRaf) cancelAnimationFrame(recomputeRaf);
    };
  });

  return (
    <>
      <Show when={edges().above}>
        {(edge) => (
          <EdgePill
            class="sidebar-unread-edge-top"
            edge={edge()}
            onClick={() => scrollToward(-1)}
            up
          />
        )}
      </Show>
      <Show when={edges().below}>
        {(edge) => (
          <EdgePill
            class="sidebar-unread-edge-bottom"
            edge={edge()}
            onClick={() => scrollToward(1)}
            up={false}
          />
        )}
      </Show>
    </>
  );
}
