import type { RichTextInputProps } from "@slock/blockkit";
import { narrowByType } from "@slock/core";
import type { Block, RichTextBlock } from "@slock/types";
import { INLINE_STYLE_FORMATS } from "@slock/ui/editor/formats";
import type { ProseEditor } from "@slock/ui/editor/prose";
import RichEditor from "@slock/ui/editor/RichEditor";
import { createSignal } from "solid-js";
import "../api/MrkdwnComposer.css";
import { useEditorEnabled } from "../api/editor/useEditorEnabled";
import { buildRichTextBlocks } from "../lib/richTextBuild";
import { loadRichTextIntoEditor } from "../lib/richTextLoad";

const FORMATS = [...INLINE_STYLE_FORMATS, "link", "blockquote", "list", "listOffset", "code-block"];

export default function RichTextInput(props: RichTextInputProps) {
  const [editor, setEditor] = createSignal<ProseEditor>();

  useEditorEnabled(editor, () => props.disabled);

  return (
    <div class={["mrkdwn-composer multiline", { disabled: props.disabled }]}>
      <RichEditor
        checklists
        formats={FORMATS}
        onReady={(e) => {
          if (props.initial) loadRichTextIntoEditor(e, [props.initial]);
          setEditor(e);
          e.onChange(() => {
            const value = buildRichTextBlocks(e.getOps())
              .map((block) => narrowByType<Block, RichTextBlock>(block, "rich_text"))
              .find(Boolean);
            if (value) props.onChange(value);
          });
        }}
        placeholder={props.placeholder}
      />
    </div>
  );
}
