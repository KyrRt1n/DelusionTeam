import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { pilotDatabaseUrl } from "./pilotDatabase.js";

function run(): void {
  const [command, ...extra] = process.argv.slice(2);
  if (extra.length || (command !== "migrate" && command !== "studio")) {
    console.error("Use the recipe:migrate or recipe:studio script without extra arguments.");
    process.exitCode = 1;
    return;
  }

  const databaseUrl = pilotDatabaseUrl();
  const prisma = createRequire(import.meta.url).resolve("prisma");
  const args = command === "migrate"
    ? ["migrate", "deploy"]
    : ["studio", "--hostname", "127.0.0.1", "--browser", "none"];
  const result = spawnSync(process.execPath, [prisma, ...args], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "inherit",
  });
  if (result.error) throw new Error("The Prisma CLI could not be started.");
  process.exitCode = result.status ?? 1;
}

try {
  run();
} catch (error) {
  console.error(error instanceof Error ? error.message : "The pilot database command failed.");
  process.exitCode = 1;
}
