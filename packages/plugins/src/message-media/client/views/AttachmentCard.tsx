import type { BlockActionContext } from "@slock/blockkit";
import { formatSlackDateTokens, LegacyAttachmentActions, Mrkdwn, safeColor } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import type { Attachment } from "@slock/types";
import { MediaFrame } from "@slock/ui";
import { Show } from "solid-js";
import AttachmentIcon from "../api/AttachmentIcon";
import { attachmentUrl, bareImageTitle } from "../api/attachmentSource";
import AttachmentContent from "./AttachmentContent";
import AttachmentHeader from "./AttachmentHeader";
import AttachmentImage from "./AttachmentImage";
import "./AttachmentCard.css";

const env = service("env");

function footerText(a: Attachment) {
  const date = a.ts ? formatSlackDateTokens("{date_short}", Number(a.ts), env.now()) : undefined;
  return [a.footer, date].filter(Boolean).join(" · ");
}

export default function AttachmentCard(props: {
  attachment: Attachment;
  context: BlockActionContext;
}) {
  const a = props.attachment;
  const imageTitle = bareImageTitle(a);
  const color = safeColor(a.color);
  const blockContext = (): BlockActionContext => ({
    ...props.context,
    attachmentId: a.id,
    botId: a.botId ?? props.context.botId,
    botTeamId: a.botId ? a.botTeamId : props.context.botTeamId,
  });
  return (
    <>
      <Show when={imageTitle === "GIF" ? undefined : a.pretext}>
        {(pretext) => (
          <div class="attachment-pretext">
            <Mrkdwn text={pretext()} />
          </div>
        )}
      </Show>
      <Show
        fallback={
          <div
            class={[
              "attachment-card flex-col",
              { "attachment-card-colored": !!color, "attachment-card-link": !!a.fromUrl },
            ]}
            style={{ "--attachment-color": color }}
          >
            <AttachmentHeader attachment={a} />
            <AttachmentContent attachment={a} context={blockContext()} />
            <Show when={a.actions?.length ? a.actions : undefined}>
              {(actions) => (
                <LegacyAttachmentActions
                  actions={actions()}
                  attachmentId={a.id}
                  callbackId={a.callbackId}
                  context={props.context}
                />
              )}
            </Show>
            <Show when={footerText(a)}>
              {(footer) => (
                <div class="attachment-footer flex-align-center">
                  <AttachmentIcon src={a.footerIcon} />
                  <span>
                    <Mrkdwn text={footer()} />
                  </span>
                </div>
              )}
            </Show>
          </div>
        }
        when={imageTitle}
      >
        {(title) => (
          <MediaFrame title={title()} titleUrl={attachmentUrl(a.fromUrl)}>
            <AttachmentImage attachment={a} size="frame" />
          </MediaFrame>
        )}
      </Show>
    </>
  );
}
