import type { PlanBlock, TaskCardBlock } from "@slock/types";
import { Icon, type IconName } from "@slock/ui";
import type { JSX } from "@solidjs/web";
import { For, Show } from "solid-js";
import { Link } from "../mrkdwn/mrkdwnTokens";
import RichText from "./RichText";
import { SlackIcon } from "./SlackIcon";
import "./TaskCard.css";

type Status = TaskCardBlock["status"];

const STATUS_ICON: Record<Status, IconName> = {
  complete: "check-circle-filled",
  error: "close-circle-filled",
  in_progress: "subtask-progress",
};

function Disclosure(props: {
  children?: JSX.Element;
  expandable: boolean;
  icon?: string;
  meta?: string;
  status: Status;
  title?: string;
}) {
  const heading = () => (
    <>
      <Icon
        class={`bk-task-status bk-task-status--${props.status}`}
        name={STATUS_ICON[props.status]}
        size={14}
      />
      <Show when={props.icon}>{(name) => <SlackIcon name={name()} size={14} />}</Show>
      <Show when={props.title}>
        <span class="bk-task-title">{props.title}</span>
      </Show>
      <Show when={props.meta}>
        <span class="bk-task-meta">{props.meta}</span>
      </Show>
    </>
  );
  return (
    <Show
      fallback={<div class="bk-disclosure-summary flex-align-center">{heading()}</div>}
      when={props.expandable}
    >
      <details class="bk-disclosure" open={props.status === "in_progress"}>
        <summary class="bk-disclosure-summary flex-align-center">
          {heading()}
          <Icon class="bk-disclosure-caret" name="caret-down" size={12} />
        </summary>
        <div class="bk-disclosure-body flex-col">{props.children}</div>
      </details>
    </Show>
  );
}

function TaskBody(props: { block: TaskCardBlock }) {
  return (
    <>
      <Show when={props.block.details}>{(details) => <RichText block={details()} />}</Show>
      <Show when={props.block.output}>{(output) => <RichText block={output()} />}</Show>
      <Show when={props.block.sources?.length}>
        <div class="bk-task-sources">
          <For each={props.block.sources}>
            {(source) => <Link label={source.text} url={source.url} />}
          </For>
        </div>
      </Show>
    </>
  );
}

export function TaskCard(props: { block: TaskCardBlock }) {
  const hasBody = () =>
    !!(props.block.details || props.block.output || props.block.sources?.length);
  return (
    <Disclosure
      expandable={hasBody()}
      icon={props.block.icon?.name}
      status={props.block.status}
      title={props.block.hide_title ? undefined : props.block.title}
    >
      <TaskBody block={props.block} />
    </Disclosure>
  );
}

function planStatus(tasks: TaskCardBlock[]): Status {
  if (tasks.some((task) => task.status === "error")) return "error";
  return tasks.every((task) => task.status === "complete") ? "complete" : "in_progress";
}

export function Plan(props: { block: PlanBlock }) {
  const tasks = () => props.block.tasks ?? [];
  const done = () => tasks().filter((task) => task.status === "complete").length;
  return (
    <Disclosure
      expandable={tasks().length > 0}
      meta={`${done()}/${tasks().length}`}
      status={planStatus(tasks())}
      title={props.block.title}
    >
      <For each={tasks()}>{(task) => <TaskCard block={task} />}</For>
    </Disclosure>
  );
}
