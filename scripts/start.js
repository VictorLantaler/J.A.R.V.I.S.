import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.dirname(ROOT);
const LOCAL_FASTAPI_URL = "http://127.0.0.1:8010";
const HEALTH_CHECK_TIMEOUT_MS = 1000;
const STARTUP_TIMEOUT_MS = 15_000;

dotenv.config({ path: path.join(PROJECT_ROOT, ".env") });

const configuredFastApiUrl = process.env.JARVIS_FASTAPI_URL?.trim();
const fastApiUrl = configuredFastApiUrl || LOCAL_FASTAPI_URL;
process.env.JARVIS_FASTAPI_URL = fastApiUrl;

let fastApiProcess;
let expressProcess;
let shuttingDown = false;
let fastApiStartError = false;

async function isFastApiHealthy() {
  try {
    const response = await fetch(`${fastApiUrl}/api/health`, {
      signal: AbortSignal.timeout(HEALTH_CHECK_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForFastApi() {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (fastApiStartError) return false;
    if (fastApiProcess?.exitCode !== null && fastApiProcess?.exitCode !== undefined) {
      return false;
    }
    if (await isFastApiHealthy()) return true;
    await delay(250);
  }
  return false;
}

async function startFastApiIfNeeded() {
  if (fastApiUrl !== LOCAL_FASTAPI_URL) {
    console.log("A usar o serviço FastAPI configurado externamente.");
    return;
  }
  if (await isFastApiHealthy()) {
    console.log("FastAPI local já está ativo em 127.0.0.1:8010.");
    return;
  }

  const python = path.join(
    PROJECT_ROOT,
    ".venv",
    process.platform === "win32" ? "Scripts" : "bin",
    process.platform === "win32" ? "python.exe" : "python",
  );
  fastApiProcess = spawn(
    python,
    ["-m", "uvicorn", "backend.app.main:app", "--host", "127.0.0.1", "--port", "8010"],
    { cwd: PROJECT_ROOT, env: process.env, stdio: "inherit" },
  );
  fastApiProcess.on("error", (error) => {
    fastApiStartError = true;
    console.error(`Não foi possível iniciar o serviço FastAPI: ${error.message}`);
  });

  if (await waitForFastApi()) {
    console.log("FastAPI local pronto em http://127.0.0.1:8010.");
    return;
  }
  console.error(
    "FastAPI não ficou disponível. O Express será iniciado, mas a automação continuará indisponível até o serviço Python responder.",
  );
}

function stopChildren(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  expressProcess?.kill(signal);
  fastApiProcess?.kill(signal);
}

process.once("SIGINT", () => stopChildren("SIGINT"));
process.once("SIGTERM", () => stopChildren("SIGTERM"));

await startFastApiIfNeeded();

expressProcess = spawn(process.execPath, [path.join(PROJECT_ROOT, "server.js")], {
  cwd: PROJECT_ROOT,
  env: process.env,
  stdio: "inherit",
});

expressProcess.on("error", (error) => {
  console.error(`Não foi possível iniciar o servidor Express: ${error.message}`);
  stopChildren("SIGTERM");
  process.exitCode = 1;
});

expressProcess.on("exit", (code, signal) => {
  if (!shuttingDown) {
    shuttingDown = true;
    fastApiProcess?.kill(signal || "SIGTERM");
  }
  process.exitCode = code ?? (signal ? 1 : 0);
});
