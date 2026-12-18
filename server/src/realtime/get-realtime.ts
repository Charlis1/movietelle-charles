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

let realtime: RealtimeDirectServer<RawSqlQuery<unknown>> | null = null;

export function getRealtimeServer(): RealtimeDirectServer<
  RawSqlQuery<unknown>
> {
  if (!realtime) {
    realtime = createRealtime({
      secret: env.realtime.secret,
      db: databaseNameFromUrl(env.postgres.databaseUrl),
      url: env.realtime.url,
    });
  }
  return realtime;
}
