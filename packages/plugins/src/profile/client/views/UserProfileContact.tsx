import type { ProfileFieldDef, User } from "@slock/types";
import { createCopyFeedback, IconButton } from "@slock/ui";
import { For, Match, Show, Switch } from "solid-js";
import ProfileFileField from "./ProfileFileField";
import type { ProfileForm } from "./profileForm";
import UserProfileFieldValue from "./UserProfileFieldValue";
import { formatStartDate } from "./userProfileTime";
import "./UserProfileContact.css";

type CustomField = { id: string; label: string; value: string; alt?: string; type?: string };

function StaticField(props: { field: CustomField }) {
  return (
    <div class="user-profile-field">
      <div class="user-profile-field-label text-muted">{props.field.label}</div>
      <UserProfileFieldValue
        alt={props.field.alt}
        type={props.field.type}
        value={props.field.value}
      />
    </div>
  );
}

export default function UserProfileContact(props: {
  user: User;
  isSelf: boolean;
  email: string | undefined;
  startDate: string | undefined;
  customFields: CustomField[];
  editableFields: ProfileFieldDef[];
  form: ProfileForm;
}) {
  const [copiedKey, copy] = createCopyFeedback();
  const valueFor = (id: string) => props.customFields.find((entry) => entry.id === id);
  return (
    <div class="user-profile-section">
      <h3 class="user-profile-section-title">Contact information</h3>
      <Show
        fallback={
          <Show when={props.user.realName}>
            {(name) => (
              <StaticField field={{ id: "real_name", label: "Full name", value: name() }} />
            )}
          </Show>
        }
        when={props.isSelf}
      >
        <div class="user-profile-field">
          <label class="user-profile-field-label text-muted" for="profile-full-name">
            Full name
          </label>
          <input
            class="user-profile-field-input"
            data-commit-on-enter
            disabled={props.form.isSavingField("fullName")}
            id="profile-full-name"
            onBlur={() => props.form.commitSelfField("fullName")}
            onInput={(event) => props.form.setInput("fullName", event.currentTarget.value)}
            type="text"
            value={props.form.inputs.fullName}
          />
        </div>
      </Show>
      <Show when={props.user.username}>
        {(username) => (
          <StaticField field={{ id: "username", label: "Username", value: username() }} />
        )}
      </Show>
      <Show when={props.email}>
        <div class="user-profile-field">
          <div class="user-profile-field-label text-muted">Email</div>
          <a
            class="user-profile-field-value user-profile-field-link"
            href={`mailto:${props.email}`}
          >
            {props.email}
          </a>
        </div>
      </Show>
      <Show when={props.user.phone}>
        <div class="user-profile-field">
          <div class="user-profile-field-label text-muted">Phone</div>
          <div class="user-profile-field-value">{props.user.phone}</div>
        </div>
      </Show>
      <Show when={formatStartDate(props.startDate)}>
        <div class="user-profile-field">
          <div class="user-profile-field-label text-muted">Start date</div>
          <div class="user-profile-field-value">{formatStartDate(props.startDate)}</div>
        </div>
      </Show>
      <Show
        fallback={
          <For each={props.editableFields}>
            {(field) => (
              <Switch
                fallback={
                  <Show when={valueFor(field.id)}>
                    {(entry) => <StaticField field={entry()} />}
                  </Show>
                }
              >
                <Match when={!field.readOnly && field.type === "file"}>
                  <ProfileFileField
                    field={field}
                    form={props.form}
                    value={valueFor(field.id)?.value}
                  />
                </Match>
                <Match when={!field.readOnly}>
                  <div class="user-profile-field">
                    <label
                      class="user-profile-field-label text-muted"
                      for={`profile-field-${field.id}`}
                    >
                      {field.label}
                    </label>
                    <input
                      class="user-profile-field-input"
                      disabled={props.form.isSavingField(`custom:${field.id}`)}
                      id={`profile-field-${field.id}`}
                      onBlur={() => props.form.commitCustomField(field.id)}
                      onInput={(event) =>
                        props.form.setCustomValue(field.id, event.currentTarget.value)
                      }
                      data-commit-on-enter
                      type={field.type === "date" ? "date" : "text"}
                      value={props.form.customValues[field.id] ?? ""}
                    />
                  </div>
                </Match>
              </Switch>
            )}
          </For>
        }
        when={!props.isSelf}
      >
        <For each={props.customFields}>{(field) => <StaticField field={field} />}</For>
      </Show>
      <For
        each={[
          {
            label: "User ID",
            value: props.user.id === props.user.botId ? undefined : props.user.id,
          },
          { label: "Bot ID", value: props.user.botId },
          { label: "App ID", value: props.user.appId },
        ]}
      >
        {(entry) => (
          <Show when={entry.value}>
            {(value) => (
              <div class="user-profile-field">
                <div class="user-profile-field-label text-muted">{entry.label}</div>
                <div class="user-profile-copyable-value flex-align-center gap-xs">
                  <code class="user-profile-field-value truncate">{value()}</code>
                  <IconButton
                    class="user-profile-copy-btn"
                    icon={copiedKey() === value() ? "check" : "copy"}
                    iconSize={15}
                    aria-label={copiedKey() === value() ? "Copied" : `Copy ${entry.label}`}
                    onClick={() => void copy(value(), value())}
                    size="sm"
                  />
                </div>
              </div>
            )}
          </Show>
        )}
      </For>
    </div>
  );
}
