// Starts backend and frontend dev servers together without extra dependencies.
// `npm run dev --workspaces` runs workspaces one after another, so the second
// server would never start; this script runs both and stops both on exit.

import { spawn } from "node:child_process";

const workspaces = ["backend", "frontend"];
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

const children = workspaces.map((workspace) => {
  const child = spawn(npm, ["run", "dev", `--workspace=${workspace}`], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  child.on("exit", (code) => {
    if (code) {
      console.error(`[dev] ${workspace} exited with code ${code}`);
      stopAll(code);
    }
  });
  return child;
});

function stopAll(code = 0) {
  for (const child of children) child.kill("SIGTERM");
  process.exit(code);
}

process.on("SIGINT", () => stopAll());
process.on("SIGTERM", () => stopAll());
