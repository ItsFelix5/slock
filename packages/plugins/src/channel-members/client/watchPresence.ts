import { service } from "@slock/core/solid";
import type { UserId } from "@slock/types";
import { type Accessor, createEffect } from "solid-js";

const env = service("env");
const realtime = service("realtime");

const PRESENCE_REFRESH_MS = 60_000;
const PRESENCE_QUERY_LIMIT = 500;

export function watchPresence(userIds: Accessor<UserId[] | undefined>) {
  createEffect(
    () => ({ connected: realtime.gatewayConnected(), ids: userIds() }),
    ({ connected, ids }) => {
      if (!(connected && ids?.length)) return;
      const latest = ids.slice(-PRESENCE_QUERY_LIMIT);
      const ask = () => realtime.send({ ids: latest, type: "query_presence" });
      ask();
      const timer = env.setInterval(ask, PRESENCE_REFRESH_MS);
      return () => env.clearInterval(timer);
    },
  );
}
