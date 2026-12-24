import { service } from "@slock/core/solid";
import { AddRowButton, DisclosureRow, Select } from "@slock/ui";
import { createSignal, For } from "solid-js";
import { isLevel } from "../../protocol/levels";
import { LEVEL_LABELS, LEVEL_SELECT_OPTIONS } from "../levelText";
import GroupEditor from "./GroupEditor";
import { memberLabel, userLabel } from "./memberText";
import PingwordsEditor from "./PingwordsEditor";
import VipEditor from "./VipEditor";

const groups = service("notification-groups");

const VIP_OPTIONS = [
  { label: LEVEL_LABELS.notify, value: "notify" },
  { label: LEVEL_LABELS.breakthrough, value: "breakthrough" },
];

export default function GroupsSection() {
  const [open, setOpen] = createSignal<string>();
  const [fresh, setFresh] = createSignal<string>();
  const toggle = (id: string) => {
    setFresh(undefined);
    setOpen(open() === id ? undefined : id);
  };
  const add = () => {
    const id = crypto.randomUUID();
    groups.saveGroup({ id, level: "notify", members: [], name: "New group" });
    setFresh(id);
    setOpen(id);
  };

  return (
    <>
      <div class="settings-heading flex-between">
        Groups
        <AddRowButton icon="plus" label="Add group" onClick={add} />
      </div>
      <div class="settings-section">
        <DisclosureRow
          onToggle={() => toggle("vip")}
          open={open() === "vip"}
          summary={groups.vipUserIds().map(userLabel).join(", ") || "No one yet"}
          title="VIPs"
          trailing={
            <Select
              compact
              onChange={(value) => void groups.setVipOverridesDnd(value === "breakthrough")}
              options={VIP_OPTIONS}
              value={groups.vipOverridesDnd() ? "breakthrough" : "notify"}
            />
          }
        >
          <VipEditor />
        </DisclosureRow>
        <DisclosureRow
          onToggle={() => toggle("pingwords")}
          open={open() === "pingwords"}
          summary={
            groups
              .pingwords()
              .map((entry) => entry.word)
              .join(", ") || "No words yet"
          }
          title="Pingwords"
        >
          <PingwordsEditor />
        </DisclosureRow>
        <For each={groups.customGroups()} keyed={false}>
          {(group) => (
            <DisclosureRow
              onToggle={() => toggle(group().id)}
              open={open() === group().id}
              summary={group().members.map(memberLabel).join(", ") || "No members yet"}
              title={group().name.trim() || "Untitled"}
              trailing={
                <Select
                  compact
                  onChange={(level) => {
                    if (isLevel(level)) groups.saveGroup({ ...group(), level });
                  }}
                  options={LEVEL_SELECT_OPTIONS}
                  value={group().level}
                />
              }
            >
              <GroupEditor focusName={fresh() === group().id} group={group()} />
            </DisclosureRow>
          )}
        </For>
      </div>
    </>
  );
}
