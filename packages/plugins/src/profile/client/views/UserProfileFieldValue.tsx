import { EmojiText } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import { useFileDetail } from "@slock/plugins/files/client/api/fileDetailQuery";
import MessageFiles from "@slock/plugins/message-media/client/api/MessageFiles";
import { isFileId, isUserId } from "@slock/slack";
import { Avatar } from "@slock/ui";
import { Errored, For, Loading, Match, Show, Switch } from "solid-js";
import { formatStartDate } from "./userProfileTime";

const usersStore = service("users");

const URL_VALUE_RE = /^https?:\/\/\S+$/i;

const note = (text: string) => <div class="text-muted text-sm">{text}</div>;

function FileFieldValue(props: { id: string }) {
  const detail = useFileDetail(() => (isFileId(props.id) ? props.id : undefined));
  return (
    <Errored fallback={() => note("File unavailable")}>
      <Loading fallback={note("Loading file…")}>
        <Show fallback={note("File unavailable")} when={detail()?.file}>
          {(file) => <MessageFiles files={[file()]} />}
        </Show>
      </Loading>
    </Errored>
  );
}

function UserFieldValue(props: { ids: string }) {
  return (
    <div class="user-profile-field-users flex-col">
      <For each={props.ids.split(",")}>
        {(id) => (
          <Show
            fallback={note(
              isUserId(id) && !usersStore.isUserUnavailable(id) ? "Loading…" : "Unknown person",
            )}
            when={isUserId(id) ? usersStore.userById(id) : undefined}
          >
            {(user) => (
              <button
                class="user-profile-field-user btn-reset flex-align-center"
                onClick={() => usersStore.openUserProfile(user().id)}
                type="button"
              >
                <Avatar size="small" user={user()} />
                <span class="truncate">{user().name}</span>
              </button>
            )}
          </Show>
        )}
      </For>
    </div>
  );
}

export default function UserProfileFieldValue(props: {
  type?: string;
  value: string;
  alt?: string;
}) {
  const text = () => props.alt || props.value;
  return (
    <Switch
      fallback={
        <div class="user-profile-field-value">
          <EmojiText text={text()} />
        </div>
      }
    >
      <Match when={props.type === "user"}>
        <UserFieldValue ids={props.value} />
      </Match>
      <Match when={props.type === "file"}>
        <For each={props.value.split(",")}>{(id) => <FileFieldValue id={id} />}</For>
      </Match>
      <Match when={props.type === "date"}>
        <div class="user-profile-field-value">{formatStartDate(props.value) ?? props.value}</div>
      </Match>
      <Match when={URL_VALUE_RE.test(props.value)}>
        <a
          class="user-profile-field-value user-profile-field-link"
          href={props.value}
          rel="noopener noreferrer"
          target="_blank"
        >
          <EmojiText text={text()} />
        </a>
      </Match>
    </Switch>
  );
}
