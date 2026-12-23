import type { Setup } from "@slock/core";
import { service } from "@slock/core/solid";
import { IconButton, type IconName } from "@slock/ui";
import { createSignal } from "solid-js";
import { reportChannelNamesToFlaron } from "./report";

type ReportState = "idle" | "sending" | "sent" | "failed";

const STATE_ICONS: Record<ReportState, IconName> = {
  failed: "warning",
  idle: "cloud-upload",
  sending: "cloud-upload",
  sent: "check",
};

const setup: Setup = (ctx) => {
  const channels = service("channels");

  function ReportRow() {
    const [state, setState] = createSignal<ReportState>("idle");

    async function report() {
      setState("sending");
      try {
        await reportChannelNamesToFlaron(
          channels
            .channels()
            .filter((channel) => channel.private)
            .map((channel) => channel.name),
        );
        setState("sent");
      } catch {
        setState("failed");
      }
    }

    return (
      <div class="settings-row flex-between">
        <div class="settings-row-label">Send private channels to Flaron</div>
        <IconButton
          disabled={state() === "sending"}
          icon={STATE_ICONS[state()]}
          aria-label={
            state() === "sending"
              ? "Sending…"
              : state() === "sent"
                ? "Sent to Flaron"
                : "Send private channel names to Flaron"
          }
          onClick={report}
          size="sm"
        />
      </div>
    );
  }

  ctx.add("account.section", ReportRow, { order: 20 });
};

export default setup;
