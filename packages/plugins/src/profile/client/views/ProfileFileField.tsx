import type { ProfileFieldDef } from "@slock/types";
import { ariaBoolean, IconButton } from "@slock/ui";
import { Show } from "solid-js";
import type { ProfileForm } from "./profileForm";
import UserProfileFieldValue from "./UserProfileFieldValue";

export default function ProfileFileField(props: {
  field: ProfileFieldDef;
  value: string | undefined;
  form: ProfileForm;
}) {
  let input: HTMLInputElement | undefined;
  const saving = () => props.form.isSavingField(`custom:${props.field.id}`);

  return (
    <div class="user-profile-field">
      <div class="flex-between">
        <div class="user-profile-field-label text-muted">{props.field.label}</div>
        <IconButton
          aria-busy={ariaBoolean(saving())}
          class="busy"
          disabled={saving()}
          icon="attachment"
          onClick={() => input?.click()}
          size="sm"
        />
      </div>
      <input
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void props.form.uploadCustomField(props.field.id, file);
          event.currentTarget.value = "";
        }}
        ref={input}
        type="file"
      />
      <Show when={props.value}>
        {(value) => <UserProfileFieldValue type="file" value={value()} />}
      </Show>
    </div>
  );
}
