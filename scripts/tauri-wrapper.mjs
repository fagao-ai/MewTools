import { spawnSync } from "node:child_process";

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: process.env,
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const tauriArgs = process.argv.slice(2);

if (tauriArgs[0] === "dev") {
  run("pnpm", ["build:all"]);
}

run("tauri", tauriArgs);
