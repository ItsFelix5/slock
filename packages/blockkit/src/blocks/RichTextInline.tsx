import { logUnknown } from "@slock/core";
import {
  ifPresent,
  isChannelId,
  isFileId,
  isUserId,
  messageMentionUrl,
  parseUserId,
} from "@slock/slack";
import { getCachedWorkspaceDomain } from "@slock/slack/client";
import type {
  RichTextInlineElement,
  RichTextMessageMentionElement,
  RichTextStyle,
} from "@slock/types";
import { For } from "solid-js";
import EmojiText, { EmojiGlyph } from "../emoji/EmojiText";
import { hexCodepointsToEmoji } from "../emoji/emoji";
import {
  CanvasMention,
  DateToken,
  Link,
  LinkToken,
  Mention,
  MessageLinkMention,
  TimeAwareText,
  UsergroupMention,
} from "../mrkdwn/mrkdwnTokens";
import { safeColor } from "../safeColor";
import "@slock/ui/tag/tag.css";
import "../mrkdwn/mrkdwn.css";
import "../mrkdwn/mrkdwnTokens.css";

function styleClasses(style: RichTextStyle | undefined) {
  return {
    "bk-rt-bold": !!style?.bold,
    "bk-inline-code": !!style?.code,
    "bk-rt-highlight": !!(style?.highlight || style?.client_highlight),
    "bk-rt-italic": !!style?.italic,
    "bk-rt-strike": !!style?.strike,
    "bk-rt-underline": !!style?.underline,
  };
}

function MessageMentionView(props: { el: RichTextMessageMentionElement }) {
  const { el } = props;
  const url = messageMentionUrl(el, getCachedWorkspaceDomain());
  const mention = isChannelId(el.channel_id) ? (
    <MessageLinkMention
      authorId={ifPresent(parseUserId, el.author_id)}
      channelId={el.channel_id}
      url={url}
    />
  ) : (
    <Link label={el.text} url={url} />
  );
  return el.style ? <span class={styleClasses(el.style)}>{mention}</span> : mention;
}

function RichTextLeaf(props: { el: RichTextInlineElement }) {
  const { el } = props;
  switch (el.type) {
    case "text": {
      const textClass = ["bk-rt-text", styleClasses(el.style)];
      return (
        <span class={textClass}>
          <TimeAwareText text={el.text} />
        </span>
      );
    }
    case "link": {
      const link = <LinkToken label={el.text} url={el.url} />;
      return el.style ? <span class={styleClasses(el.style)}>{link}</span> : link;
    }
    case "emoji": {
      const unicode = el.unicode && hexCodepointsToEmoji(el.unicode);
      return unicode ? (
        <EmojiGlyph glyph={unicode} name={el.name} />
      ) : (
        <EmojiText text={`:${el.name}:`} />
      );
    }
    case "user":
    case "canvas_user_mention":
      return isUserId(el.user_id) ? (
        <Mention bold={el.style?.bold} id={el.user_id} kind="user" />
      ) : null;
    case "channel":
      return isChannelId(el.channel_id) ? (
        <Mention bold={el.style?.bold} id={el.channel_id} kind="channel" />
      ) : null;
    case "usergroup":
      return el.usergroup_id ? <UsergroupMention id={el.usergroup_id} /> : null;
    case "broadcast":
      return (
        <span class="bk-mention bk-mention-broadcast" data-broadcast={el.range.split("|")[0]}>
          @{el.range.split("|")[0]}
        </span>
      );
    case "color":
      return (
        <span class="bk-color-swatch">
          <span class="bk-color-dot" style={{ background: safeColor(el.value) }} />
          {el.value}
        </span>
      );
    case "tag":
      return (
        <span class={["bk-tag", `bk-tag-${el.color ?? "gray"}`, styleClasses(el.style)]}>
          {el.text}
        </span>
      );
    case "date":
      return (
        <DateToken
          fallback={el.fallback}
          format={el.format}
          timestamp={el.timestamp}
          url={el.url}
        />
      );
    case "message_mention":
      return <MessageMentionView el={el} />;
    case "canvas":
      return isFileId(el.file_id) ? (
        <CanvasMention fileId={el.file_id} label={el.text === el.url ? undefined : el.text} />
      ) : null;
    case "canvas_message_unfurl":
      return (
        <MessageMentionView
          el={{
            channel_id: el.root_message_channel,
            message_ts: el.root_message_ts,
            style: el.style,
            type: "message_mention",
          }}
        />
      );
    case "attachment_mention":
    case "citation":
    case "work_object_mention":
      return <Link label={el.text} url={el.url} />;
    case "file":
    case "list_record":
    case "workflow_mention":
      return el.url ? <Link label={el.text} url={el.url} /> : el.text;
    case "team":
      return <span class="bk-mention">Workspace</span>;
    case "salesforce_data_field":
      return el.salesforce_field_label ?? "Salesforce field";
    default:
      logUnknown("rich text element", el satisfies never);
      return null;
  }
}

export default function RichTextInline(props: { elements: RichTextInlineElement[] }) {
  return <For each={props.elements}>{(el) => <RichTextLeaf el={el} />}</For>;
}
