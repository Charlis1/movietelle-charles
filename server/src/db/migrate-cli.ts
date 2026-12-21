import "../load-env.js";
import "../env.js";
import { runMigrations } from "./migrate.js";

try {
  await runMigrations();
  console.log("Migrations complete.");
} catch (error) {
  console.error("Migration failed:", error);
  process.exitCode = 1;
}
