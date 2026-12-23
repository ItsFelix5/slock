import { splitHighlightWords } from "@slock/blockkit";
import { service } from "@slock/core/solid";
import { defineMutation } from "@slock/plugins/query/client/api";
import type { Overlay } from "@slock/resource";
import type { ChannelId, ChannelNotify, UserPrefs } from "@slock/types";
import { createMemo } from "solid-js";
import { setChannelNotification, setHighlightWords } from "./requests";

const feedback = service("feedback");

type NotifyValue = NonNullable<ChannelNotify[keyof ChannelNotify]>;

export function createNotificationPrefs(deps: {
  overlayUserPrefs: (change: (current: UserPrefs) => UserPrefs) => Overlay;
  userPrefs: () => UserPrefs | undefined;
}) {
  const channelNotify = (channelId: ChannelId): ChannelNotify =>
    deps.userPrefs()?.channelNotifications[channelId] ?? {};
  const highlightWords = createMemo(() => deps.userPrefs()?.highlightWords ?? []);
  const preferencesReady = () => deps.userPrefs() !== undefined;

  function requirePreferences(feedbackKey: string): boolean {
    if (preferencesReady()) return true;
    feedback.error(feedbackKey, "Preferences are unavailable. Try loading them again.");
    return false;
  }

  const changing = defineMutation<{
    channelId: ChannelId;
    key: keyof ChannelNotify;
    value: NotifyValue;
  }>({
    key: ({ channelId, key }) => `${channelId}:${key}`,
    mode: "single",
    onError: (error, { channelId }) => {
      console.error("Failed to set channel notification preference", error);
      feedback.error(channelId, "Failed to update notification settings.");
    },
    onSuccess: (_, { channelId, key, value }) => {
      if (key !== "muted") return;
      feedback.undo.push({
        label: value ? "mute channel" : "unmute channel",
        undo: () => void toggleMuteChannel(channelId),
      });
    },
    optimistic: ({ channelId, key, value }, transaction) =>
      transaction.hold(
        deps.overlayUserPrefs((prefs) => ({
          ...prefs,
          channelNotifications: {
            ...prefs.channelNotifications,
            [channelId]: { ...prefs.channelNotifications[channelId], [key]: value },
          },
        })),
      ),
    run: ({ channelId, key, value }) => setChannelNotification(channelId, key, value),
  });

  const isNotifyPending = (channelId: ChannelId, key: keyof ChannelNotify) =>
    !preferencesReady() || changing.pending(`${channelId}:${key}`);

  function setChannelNotify<K extends keyof ChannelNotify>(
    channelId: ChannelId,
    key: K,
    value: NonNullable<ChannelNotify[K]>,
  ): Promise<boolean> {
    if (!requirePreferences(channelId)) return Promise.resolve(false);
    return changing.run({ channelId, key, value });
  }

  const toggleMuteChannel = (channelId: ChannelId) =>
    setChannelNotify(channelId, "muted", !channelNotify(channelId).muted);

  const highlighting = defineMutation<string[]>({
    mode: "single",
    onError: (error) => {
      console.error("Failed to set pingwords", error);
      feedback.error("pingwords", "Failed to update pingwords.");
    },
    optimistic: (words, transaction) =>
      transaction.hold(deps.overlayUserPrefs((prefs) => ({ ...prefs, highlightWords: words }))),
    run: setHighlightWords,
  });

  const saveHighlightWords = (words: string[]) =>
    requirePreferences("pingwords") ? highlighting.run(words) : Promise.resolve(false);

  function addHighlightWord(word: string): Promise<boolean> {
    const trimmed = word.trim();
    if (!trimmed || highlightWords().some((w) => w.toLowerCase() === trimmed.toLowerCase()))
      return Promise.resolve(false);
    return saveHighlightWords([...highlightWords(), trimmed]);
  }

  return {
    addHighlightWord,
    channelNotify,
    globalNotifications: () => deps.userPrefs()?.globalNotifications,
    highlightWords,
    isChannelMuted: (channelId: ChannelId) => !!channelNotify(channelId).muted,
    isChannelNotifyAll: (channelId: ChannelId) => channelNotify(channelId).desktop === "everything",
    isHighlightWordsPending: () => !preferencesReady() || highlighting.pending(),
    isNotifyPending,
    matchingHighlightWord: (text: string) =>
      splitHighlightWords(text, highlightWords()).find((seg) => seg.highlighted)?.text,
    preferencesReady,
    removeHighlightWord: (word: string) =>
      saveHighlightWords(highlightWords().filter((other) => other !== word)),
    setChannelNotify,
    toggleMuteChannel,
  };
}
