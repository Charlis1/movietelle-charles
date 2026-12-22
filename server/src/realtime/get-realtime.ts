import {
  createRealtime,
  type RealtimeDirectServer,
  type RawSqlQuery,
} from "@neon/realtime/server";
import { env } from "../env.js";

function databaseNameFromUrl(databaseUrl: string): string {
  const pathname = new URL(databaseUrl).pathname.replace(/^\//, "");
  return pathname || "neondb";
}

function createRealtimeClient(): RealtimeDirectServer<RawSqlQuery<unknown>> {
  return createRealtime({
    secret: env.realtime.secret,
    db: databaseNameFromUrl(env.postgres.databaseUrl),
    url: env.realtime.url,
  });
}

let realtime: RealtimeDirectServer<RawSqlQuery<unknown>> | null = null;

export function getRealtimeServer(): RealtimeDirectServer<
  RawSqlQuery<unknown>
> {
  if (!realtime) {
    realtime = createRealtimeClient();
  }
  return realtime;
}

/**
 * A throwaway client for diagnostics. Closing it never affects the shared
 * server used by live admin queues.
 */
export function createIsolatedRealtimeServer(): RealtimeDirectServer<
  RawSqlQuery<unknown>
> {
  return createRealtimeClient();
}
