import { service } from "@slock/core/solid";
import { createMemo, createSignal, onSettled } from "solid-js";
import { bindLinePrefix } from "./blockShortcuts";
import ColumnBreakBlot from "./ColumnBreakBlot";
import ContainerBlot from "./ContainerBlot";
import ContextBlot from "./ContextBlot";
import DividerBlot from "./DividerBlot";
import { useEditorShortcuts } from "./editorShortcuts";
import type { EditorTarget } from "./editorTarget";
import FormatBubble from "./format/FormatBubble";
import LinkEditPopover from "./format/LinkEditPopover";
import { createLinkEditController } from "./format/linkEdit";
import { BASE_FORMATS, EXTENDED_FORMATS, type LinePrefixFormat } from "./formats";
import { wireLinkAutoconvert } from "./linkAutolink";
import { wireListOffsetCleanup } from "./listOffset";
import { wireArrowDownExit, wireMarkdownAutoformat } from "./markdownAutoformat";
import Quill from "./quill";
import { quillKeyboardBindings } from "./quillKeyboard";
import { stripPastedHeader, wirePasteCapture } from "./quillPaste";
import { quillTarget } from "./quillTarget";
import "./editor.css";
import "../tag/tag.css";
import "./editorLists.css";

const ui = service("ui");

interface QuillEditorProps {
  checklists?: boolean;
  extendedFormats?: boolean;
  formats?: string[];
  id?: string;
  keepPastedHeaders?: boolean;
  linkButtons?: boolean;
  lineFormats?: string[];
  linePrefixes?: LinePrefixFormat[];
  ariaLabel?: string;
  ariaMultiline?: boolean;
  onPasteFiles?: (files: FileList) => void;
  onPasteText?: (quill: Quill, event: ClipboardEvent) => boolean;
  onReady: (quill: Quill) => void;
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

export default function QuillEditor(props: QuillEditorProps) {
  let container: HTMLDivElement | undefined;
  let target: EditorTarget | undefined;
  const [mounted, setMounted] = createSignal<EditorTarget>();
  const lineFormats = () => props.lineFormats ?? [];
  const formats = createMemo(
    () =>
      props.formats ??
      ((props.extendedFormats ?? true)
        ? [
            ...BASE_FORMATS,
            ...EXTENDED_FORMATS,
            ...lineFormats(),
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
    const activeFormats = formats();
    const has = (name: string) => activeFormats.includes(name);
    const editor: Quill = new Quill(container, {
      formats: activeFormats,
      modules: {
        keyboard: {
          bindings: quillKeyboardBindings(
            () => editor,
            activeFormats,
            props.checklists ?? false,
            lineFormats(),
          ),
        },
        history: true,
        clipboard: {
          matchers: props.keepPastedHeaders ? [] : [["h1, h2, h3, h4, h5, h6", stripPastedHeader]],
        },
      },
      placeholder: props.placeholder,
    });
    target = quillTarget(editor, {
      extended: props.formats?.includes("code-block") ?? props.extendedFormats ?? true,
      lineFormats,
    });
    setMounted(target);

    if (props.id) editor.root.id = props.id;
    if (props.ariaLabel) editor.root.setAttribute("aria-label", props.ariaLabel);
    editor.root.setAttribute("role", "textbox");
    if (props.ariaMultiline !== undefined)
      editor.root.setAttribute("aria-multiline", String(props.ariaMultiline));

    if (has("divider")) DividerBlot.bindShortcut(editor);
    if (has("context")) ContextBlot.bindShortcut(editor);
    if (has("container")) ContainerBlot.bindShortcut(editor);
    if (has("columnBreak")) ColumnBreakBlot.bindShortcut(editor);
    for (const lineFormat of [...LINE_PREFIX_FORMATS, ...(props.linePrefixes ?? [])]) {
      if (has(lineFormat.format)) bindLinePrefix(editor, lineFormat);
    }

    wireMarkdownAutoformat(editor, has("code-block"));
    wireArrowDownExit(editor, lineFormats());
    if (has("listOffset")) wireListOffsetCleanup(editor);
    wireLinkAutoconvert(editor);
    editor.on("text-change", linkEdit.revalidate);
    editor.root.addEventListener("click", linkEdit.handleClick);
    editor.root.addEventListener("dblclick", linkEdit.handleDoubleClick);

    props.onReady(editor);

    const handleKeyDownCapture = (event: KeyboardEvent) => {
      if (ui.shortcuts.dispatchManual(event)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const unwirePaste = wirePasteCapture(container, editor, {
      keepPastedHeaders: props.keepPastedHeaders,
      onPasteFiles: props.onPasteFiles,
      onPasteText: props.onPasteText,
    });
    container.addEventListener("keydown", handleKeyDownCapture, true);

    return () => {
      editor.root.removeEventListener("click", linkEdit.handleClick);
      editor.root.removeEventListener("dblclick", linkEdit.handleDoubleClick);
      container?.removeEventListener("keydown", handleKeyDownCapture, true);
      unwirePaste();
    };
  });

  return (
    <>
      <div class="ql-editor-root" ref={container} />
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
