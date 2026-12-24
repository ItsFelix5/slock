import { service } from "@slock/core/solid";
import { Button, InlineFeedback, SegmentedControl } from "@slock/ui";
import { createSignal } from "solid-js";
import MemberList from "./MemberList";

const groups = service("notification-groups");
const feedback = service("feedback");

export default function PingwordsEditor() {
  const [word, setWord] = createSignal("");
  const [matchCase, setMatchCase] = createSignal(false);
  const [wholeWord, setWholeWord] = createSignal(false);

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (!word().trim()) return;
    if (await groups.addPingword(word(), { matchCase: matchCase(), wholeWord: wholeWord() }))
      setWord("");
  };

  return (
    <>
      <MemberList
        items={groups.pingwords().map((entry) => ({
          label: entry.word,
          note: [entry.matchCase && "Match case", entry.wholeWord && "Whole word"]
            .filter(Boolean)
            .join(", "),
        }))}
        onRemove={(index) => {
          const entry = groups.pingwords()[index];
          if (entry) void groups.removePingword(entry.word);
        }}
      />
      <form class="flex-col disclosure-form" onSubmit={(event) => void submit(event)}>
        <div class="disclosure-end">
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
        </div>
        <SegmentedControl class="disclosure-action">
          <button
            class={["segmented-control-btn", { active: matchCase() }]}
            onClick={() => setMatchCase(!matchCase())}
            type="button"
          >
            Match case
          </button>
          <button
            class={["segmented-control-btn", { active: wholeWord() }]}
            onClick={() => setWholeWord(!wholeWord())}
            type="button"
          >
            Whole word
          </button>
        </SegmentedControl>
      </form>
      <InlineFeedback feedback={feedback.get("pingwords")} />
    </>
  );
}
