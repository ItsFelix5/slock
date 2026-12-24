import { service } from "@slock/core/solid";
import ComposeChannelPicker from "@slock/plugins/composer/client/api/pickers/ComposeChannelPicker";
import ComposeUserPicker from "@slock/plugins/composer/client/api/pickers/ComposeUserPicker";
import { AddMenuButton, Button, Select } from "@slock/ui";
import { createSignal, Show } from "solid-js";
import type { CustomGroup, Member } from "../../protocol/groups";
import MemberList from "./MemberList";
import { memberLabel } from "./memberText";

const channels = service("channels");
const groups = service("notification-groups");

type Adding = "user" | "channel" | "section" | "word";

export default function GroupEditor(props: { focusName: boolean; group: CustomGroup }) {
  const { focusName } = props;
  const [adding, setAdding] = createSignal<Adding>();
  const [word, setWord] = createSignal("");
  const sections = () => channels.sections() ?? [];
  const change = (patch: Partial<CustomGroup>) => groups.saveGroup({ ...props.group, ...patch });
  const add = (member: Member) => {
    change({ members: [...props.group.members, member] });
    setAdding(undefined);
    setWord("");
  };
  const kinds: { label: string; kind: Adding }[] = [
    { kind: "user", label: "Person" },
    { kind: "channel", label: "Channel" },
    { kind: "section", label: "Section" },
    { kind: "word", label: "Word" },
  ];

  return (
    <>
      <input
        class="text-field"
        onInput={(event) => change({ name: event.currentTarget.value })}
        placeholder="Name"
        ref={(element) => {
          if (focusName)
            queueMicrotask(() => {
              element.focus();
              element.select();
            });
        }}
        type="text"
        value={props.group.name}
      />
      <MemberList
        items={props.group.members.map((member) => ({ label: memberLabel(member) }))}
        onRemove={(index) => change({ members: props.group.members.filter((_, i) => i !== index) })}
      />
      <Show when={adding() === "user"}>
        <div class="disclosure-picker">
          <ComposeUserPicker
            onClose={() => setAdding(undefined)}
            onSelect={(id) => add({ id, type: "user" })}
          />
        </div>
      </Show>
      <Show when={adding() === "channel"}>
        <div class="disclosure-picker">
          <ComposeChannelPicker
            onClose={() => setAdding(undefined)}
            onSelect={(id) => add({ id, type: "channel" })}
          />
        </div>
      </Show>
      <Show when={adding() === "section"}>
        <Select
          onChange={(id) => add({ id, type: "section" })}
          options={sections().map((section) => ({ label: section.name, value: section.id }))}
          placeholder="Choose a section"
          value=""
        />
      </Show>
      <Show when={adding() === "word"}>
        <form
          class="disclosure-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (word().trim()) add({ type: "word", word: word().trim() });
          }}
        >
          <input
            class="text-field"
            onInput={(event) => setWord(event.currentTarget.value)}
            placeholder="Word or phrase"
            type="text"
            value={word()}
          />
          <Button disabled={!word().trim()} size="sm" type="submit">
            Add
          </Button>
        </form>
      </Show>
      <AddMenuButton
        class="disclosure-action"
        items={kinds
          .filter(({ kind }) => kind !== "section" || sections().length)
          .map(({ kind, label }) => ({ label, onSelect: () => setAdding(kind) }))}
        label="Add member"
      />
      <Button
        class="disclosure-action"
        onClick={() => groups.removeGroup(props.group.id)}
        size="sm"
        variant="danger"
      >
        Delete group
      </Button>
    </>
  );
}
