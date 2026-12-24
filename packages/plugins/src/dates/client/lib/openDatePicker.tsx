import { formatSlackDate } from "@slock/blockkit";
import type { ComposerEditor, DateValue } from "@slock/plugins/composer/client/api";
import DatePicker from "../api/DatePicker";
import type { DateTarget } from "./dateAt";

export function openDatePicker(editor: ComposerEditor, target?: DateTarget) {
  editor.showPopover((close) => (
    <DatePicker
      initial={target?.value}
      onClose={close}
      onSelect={(timestamp, format) => {
        const prose = editor.editor();
        if (!prose) return;
        const value: DateValue = { fallback: formatSlackDate(timestamp), format, ts: timestamp };
        if (target) {
          prose.replaceOps(target.index, 1, [{ insert: { date: value } }]);
          return;
        }
        close();
        const index = prose.getSelection(true)?.index ?? prose.getLength() - 1;
        prose.replaceOps(index, 0, [{ insert: { date: value } }, { insert: " " }]);
        prose.focus();
      }}
    />
  ));
}
