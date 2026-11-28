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

server.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
server.on("exit", (code) => { process.exitCode = code ?? 1; });
