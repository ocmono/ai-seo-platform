import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
try {
  process.loadEnvFile(fileURLToPath(new URL(".env.local", root)));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const [command, ...args] = process.argv.slice(2);
const cli = fileURLToPath(new URL("node_modules/next/dist/bin/next", root));
const server = spawn(process.execPath, [cli, command, "frontend", ...args], {
  cwd: fileURLToPath(root),
  stdio: "inherit",
});

let worker;
let restart;
let stopping = false;

function startWorker() {
  worker = spawn(process.execPath, ["--import", "tsx", "workers/orchestrator/seo-audits.ts"], {
    cwd: fileURLToPath(root),
    env: { ...process.env, TSX_TSCONFIG_PATH: fileURLToPath(new URL("frontend/tsconfig.json", root)) },
    stdio: "inherit",
  });
  worker.on("error", (error) => console.error("SEO worker failed to start:", error.message));
  worker.on("close", () => {
    worker = undefined;
    if (!stopping) {
      console.warn("SEO worker stopped. Restarting in 5 seconds.");
      restart = setTimeout(startWorker, 5000);
    }
  });
}

function stopWorker() {
  stopping = true;
  clearTimeout(restart);
  worker?.kill();
}

if (command === "dev" || command === "start") startWorker();

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    stopWorker();
    server.kill(signal);
  });
}

server.on("error", (error) => {
  stopWorker();
  console.error(error.message);
  process.exitCode = 1;
});
server.on("exit", (code) => {
  stopWorker();
  process.exitCode = code ?? 1;
});
