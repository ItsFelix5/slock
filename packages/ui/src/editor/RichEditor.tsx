import { service } from "@slock/core/solid";
import { createMemo, createSignal, onSettled } from "solid-js";
import { useEditorShortcuts } from "./editorShortcuts";
import type { EditorTarget } from "./editorTarget";
import FormatBubble from "./format/FormatBubble";
import LinkEditPopover from "./format/LinkEditPopover";
import { createLinkEditController } from "./format/linkEdit";
import { BASE_FORMATS, EXTENDED_FORMATS, type LinePrefixFormat } from "./formats";
import { ProseEditor } from "./prose/ProseEditor";
import { proseTarget } from "./prose/proseTarget";
import "../tag/tag.css";
import "./prose/prose.css";
import "./prose/proseLists.css";

const ui = service("ui");

interface RichEditorProps {
  checklists?: boolean;
  extendedFormats?: boolean;
  formats?: string[];
  id?: string;
  keepPastedHeaders?: boolean;
  linkButtons?: boolean;
  lineFormats?: string[];
  linePrefixes?: LinePrefixFormat[];
  onPasteFiles?: (files: FileList) => void;
  onPasteText?: (editor: ProseEditor, event: ClipboardEvent) => boolean;
  onReady: (editor: ProseEditor) => void;
  onSubmit?: () => void;
  placeholder?: string;
}

const LINE_PREFIX_FORMATS: LinePrefixFormat[] = [
  { prefix: /^>$/, length: 1, format: "blockquote", value: true },
  { prefix: /^#$/, length: 1, format: "header", value: 1 },
  { prefix: /^##$/, length: 2, format: "header", value: 2 },
  { prefix: /^###$/, length: 3, format: "header", value: 3 },
  { prefix: /^####$/, length: 4, format: "header", value: 4 },
];

export default function RichEditor(props: RichEditorProps) {
  let container: HTMLDivElement | undefined;
  let target: EditorTarget | undefined;
  const [mounted, setMounted] = createSignal<EditorTarget>();
  const formats = createMemo(
    () =>
      props.formats ??
      ((props.extendedFormats ?? true)
        ? [
            ...BASE_FORMATS,
            ...EXTENDED_FORMATS,
            ...(props.lineFormats ?? []),
            ...(props.linkButtons ? ["link_button"] : []),
          ]
        : BASE_FORMATS),
  );
  const linkEdit = createLinkEditController(() => target);
  useEditorShortcuts(() => target, {
    codeBlocks: () => formats().includes("code-block"),
    linkButtons: () => props.linkButtons ?? false,
    onSubmit: () => props.onSubmit,
  });

  onSettled(() => {
    if (!container) return;
    const extended = props.formats?.includes("code-block") ?? props.extendedFormats ?? true;
    const editor: ProseEditor = new ProseEditor(container, {
      checklists: props.checklists,
      extended,
      formats: formats(),
      keepPastedHeaders: props.keepPastedHeaders,
      linePrefixes: [...LINE_PREFIX_FORMATS, ...(props.linePrefixes ?? [])],
      onPasteFiles: props.onPasteFiles,
      onPasteText: props.onPasteText,
      placeholder: props.placeholder,
    });
    target = proseTarget(editor, { extended });
    setMounted(target);
    if (props.id) editor.root.id = props.id;

    const offChange = editor.onChange(linkEdit.revalidate);
    editor.root.addEventListener("click", linkEdit.handleClick);
    editor.root.addEventListener("dblclick", linkEdit.handleDoubleClick);
    props.onReady(editor);

    const handleKeyDownCapture = (event: KeyboardEvent) => {
      if (ui.shortcuts.dispatchManual(event)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    container.addEventListener("keydown", handleKeyDownCapture, true);

    return () => {
      offChange();
      editor.root.removeEventListener("click", linkEdit.handleClick);
      editor.root.removeEventListener("dblclick", linkEdit.handleDoubleClick);
      container?.removeEventListener("keydown", handleKeyDownCapture, true);
      editor.destroy();
    };
  });

  return (
    <>
      <div class="rich-editor-root" ref={container} />
      <FormatBubble checklists={props.checklists} formats={formats()} target={mounted()} />
      <LinkEditPopover
        anchor={() => linkEdit.state()?.anchorEl}
        button={linkEdit.state()?.button ?? false}
        onClose={linkEdit.close}
        onToggleButton={props.linkButtons ? linkEdit.toggleButton : undefined}
        onUpdate={linkEdit.update}
        open={!!linkEdit.state()}
        text={linkEdit.state()?.text ?? ""}
        url={linkEdit.state()?.url ?? ""}
      />
    </>
  );
}
