import type { BindEditor } from "@slock/plugins/composer/client/api";
import { dateAt } from "./dateAt";
import { openDatePicker } from "./openDatePicker";

export const editDateOnClick: BindEditor = (editor, host) => {
  const onClick = (event: MouseEvent) => {
    const chip = event.target instanceof Element ? event.target.closest(".bk-date") : null;
    const target = chip ? dateAt(editor, editor.indexAtNode(chip)) : undefined;
    if (target) openDatePicker(host, target);
  };
  editor.root.addEventListener("click", onClick);
  return () => editor.root.removeEventListener("click", onClick);
};
