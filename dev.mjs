import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

const storefront = "http://localhost:5173/";
const health = "http://127.0.0.1:3000/api/health";
const processes = [];
let stopping = false;

function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of processes) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

function launch(cwd, args) {
  const child = spawn(process.execPath, args, { cwd, stdio: "inherit" });
  processes.push(child);
  child.on("exit", (code) => {
    if (stopping) return;
    process.exitCode = code ?? 1;
    stop();
  });
  child.on("error", fail);
}

function fail(error) {
  console.error(error.message);
  process.exitCode = 1;
  stop();
}

// Only a refused connection means the port is free. Never bypass Vite's lock.
async function probe(url, matches) {
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(2000),
    });
    if (response.ok && (await matches(response))) return true;
  } catch (error) {
    if (error.cause?.code === "ECONNREFUSED") return false;
  }
  throw Error(`Unable to verify NAFAS at ${url}. Check the existing service.`);
}

const apiReady = () =>
  probe(health, async (r) => (await r.json()).data?.ok === true);
async function start() {
  const [hasFront, hasApi] = await Promise.all([
    probe(storefront, async (r) => {
      const html = await r.text();
      return html.includes("/@vite/client") && html.includes("/nafas.png");
    }),
    apiReady(),
  ]);
  if (hasFront && hasApi) {
    console.log(`NAFAS is already running at ${storefront}`);
    return;
  }
  if (!hasApi) {
    launch("backend", [
      ...(existsSync("backend/.env") ? ["--env-file=.env"] : []),
      "--import",
      "tsx",
      "server.js",
    ]);
    for (let i = 0; !stopping; i++) {
      if (await apiReady()) break;
      if (i === 120) throw Error("NAFAS API unavailable");
      await wait(250);
    }
  }
  if (stopping) return;
  if (hasFront) {
    console.log(`NAFAS is ready at ${storefront}`);
    return;
  }
  launch("front", [
    "node_modules/vite/bin/vite.js",
    "--host",
    "localhost",
    "--port",
    "5173",
    "--strictPort",
  ]);
}

process.on("SIGTERM", stop);
process.on("SIGINT", stop);
start().catch(fail);
