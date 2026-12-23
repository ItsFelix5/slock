import { service } from "@slock/core/solid";
import { replyError } from "@slock/slack";
import { apiGet } from "@slock/slack/client";
import type { ProfileFieldDef } from "@slock/types";
import { Button, createClock, InlineFeedback, type Pane, PanelHeader } from "@slock/ui";
import { createMemo, createSignal, Show } from "solid-js";
import type { ProfilePaneContent } from "../api";

import ProfilePhotoEditor from "./ProfilePhotoEditor";
import "./UserProfile.css";
import { defineQuery } from "@slock/plugins/query/client/api";
import { createProfileForm } from "./profileForm";
import UserProfileContact from "./UserProfileContact";
import UserProfileInfo from "./UserProfileInfo";
import { isCustomFieldDef } from "./userProfileFieldValues";
import { createLocalTime, createTzDiff, createTzSuffix } from "./userProfileTime";

const profileFieldDefsQuery = defineQuery<null, ProfileFieldDef[]>({
  load: (_arg, { signal }) => fetchProfileFieldDefs(signal),
  name: "profileFieldDefs",
});

const feedback = service("feedback");

const viewStore = service("shell.view");
const usersStore = service("users");

export default function UserProfile(props: { pane: Pane<ProfilePaneContent> }) {
  const profileUserId = () => props.pane.content.userId;
  const profileFieldDefs = profileFieldDefsQuery.state(() => null);
  const [photoToEdit, setPhotoToEdit] = createSignal<File>();
  const user = createMemo(() => {
    const base = usersStore.userById(profileUserId());
    if (!base) return base;
    const presence = base.isBot ? undefined : usersStore.presenceFor(base.id);
    return presence ? { ...base, presence } : base;
  });
  const isSelf = () => user()?.id === usersStore.currentUserId();
  const botBio = () =>
    user()?.isBot ? usersStore.botBio(user()?.appId, user()?.botId) : undefined;
  const form = createProfileForm({
    fieldDefs: () => profileFieldDefs().data,
    user,
    userId: () => user()?.id ?? profileUserId(),
  });
  const now = createClock(60_000);
  const localTime = createLocalTime(user, now);
  const tzDiff = createTzDiff(user, now);
  const tzSuffix = createTzSuffix(user, tzDiff);
  const profile = createMemo(() => {
    const id = user()?.id;
    return id ? usersStore.profileFor(id) : undefined;
  });
  const customFields = createMemo(() => {
    const defs = profileFieldDefs().data;
    const id = user()?.id;
    const values = id ? usersStore.customFieldsFor(id) : undefined;
    if (!(defs && values?.length)) return [];
    const definitionById = new Map(defs.map((d) => [d.id, d]));
    return values
      .map((f) => ({ ...f, definition: definitionById.get(f.id) }))
      .filter(
        (f): f is typeof f & { definition: { label: string; type?: string } } =>
          !!f.definition?.label && isCustomFieldDef(f.definition),
      )
      .map(({ definition, ...field }) => ({
        ...field,
        label: definition.label,
        type: definition.type,
      }));
  });
  const editableCustomFields = createMemo(() =>
    (profileFieldDefs().data ?? []).filter(isCustomFieldDef),
  );
  return (
    <>
      <div class="user-profile-panel flex-col" data-pane={props.pane.id}>
        <PanelHeader
          canClose={viewStore.canCloseTile()}
          onClose={() => viewStore.closeTile(props.pane.id)}
          title="Profile"
        />
        <Show
          fallback={
            <div class="user-profile-body text-muted">
              {usersStore.isUserUnavailable(profileUserId())
                ? "Profile unavailable"
                : "Loading profile…"}
            </div>
          }
          when={user()}
        >
          {(u) => (
            <div class="user-profile-body">
              <InlineFeedback
                class="user-profile-feedback truncate"
                feedback={feedback.get(isSelf() ? "me" : u().id)}
                priority={2}
              />
              <UserProfileInfo
                botBio={botBio()}
                form={form}
                isSelf={isSelf()}
                localTime={localTime()}
                onPhotoSelected={setPhotoToEdit}
                tzSuffix={tzSuffix()}
                user={u()}
              />
              <UserProfileContact
                customFields={customFields()}
                editableFields={editableCustomFields()}
                form={form}
                isSelf={isSelf()}
                email={u().email ?? profile()?.email}
                startDate={u().startDate ?? profile()?.startDate}
                user={u()}
              />
              <Show when={profileFieldDefs().error}>
                <div class="user-profile-fields-warning flex-between">
                  <span>Additional profile fields are unavailable.</span>
                  <Button
                    disabled={profileFieldDefs().refreshing}
                    onClick={() => void profileFieldDefsQuery.refresh(null).catch(() => {})}
                    size="sm"
                  >
                    {profileFieldDefs().refreshing ? "Retrying…" : "Try again"}
                  </Button>
                </div>
              </Show>
            </div>
          )}
        </Show>
      </div>
      <Show when={photoToEdit()}>
        {(file) => (
          <ProfilePhotoEditor
            file={file()}
            onClose={() => setPhotoToEdit(undefined)}
            onSave={usersStore.updateMyProfilePhoto}
          />
        )}
      </Show>
    </>
  );
}

async function fetchProfileFieldDefs(signal: AbortSignal): Promise<ProfileFieldDef[]> {
  const data = await apiGet<{ fields?: ProfileFieldDef[] }>("/api/profile-fields", signal);
  if (!data.ok) throw replyError(data, "team.profile.get failed");
  return data.fields ?? [];
}
