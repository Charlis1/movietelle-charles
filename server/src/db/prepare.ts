import { runMigrations } from "./migrate.js";

export async function prepareDatabase(): Promise<void> {
  await runMigrations();
}
