import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./one-at-a-time.mjs", import.meta.url));
const folder = mkdtempSync(path.join(tmpdir(), "one-at-a-time-"));
const started: ChildProcess[] = [];
after(() => started.forEach((child) => child.kill("SIGKILL")));

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/** Runs some JavaScript through the script. */
function start(port: number, code: string, env: Record<string, string> = {}) {
  const { CI: _ci, ONE_AT_A_TIME_TURN: _turn, ...rest } = process.env;
  const child = spawn(process.execPath, [SCRIPT, process.execPath, "-e", code], {
    env: { ...rest, ONE_AT_A_TIME_PORT: String(port), ...env } as NodeJS.ProcessEnv,
    stdio: ["ignore", "ignore", "pipe"],
  });
  started.push(child);
  const run = {
    child,
    messages: "",
    ended: new Promise<number | null>((resolve) => child.on("exit", resolve)),
  };
  child.stderr!.on("data", (data) => (run.messages += data));
  return run;
}

async function until(check: () => boolean, what: string) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await sleep(100);
  }
  assert.fail(`Waited 20 seconds for ${what}`);
}

const file = (name: string) => path.join(folder, name);
const write = (name: string, value: string) =>
  `require("fs").writeFileSync(${JSON.stringify(file(name))}, String(${value}));`;
const read = (name: string) => Number(readFileSync(file(name), "utf8"));

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test("a second run waits for the first, and each ends with its command's code", async () => {
  const port = await freePort();
  const first = start(
    port,
    `${write("first-started", "1")} setTimeout(() => { ${write("first-ended", "Date.now()")} process.exit(3); }, 1500)`,
  );
  await until(() => existsSync(file("first-started")), "the first run");
  const second = start(port, write("second-started", "Date.now()"));

  assert.equal(await first.ended, 3);
  assert.equal(await second.ended, 0);
  assert.ok(read("second-started") >= read("first-ended"));
  assert.match(second.messages, /Waiting\. .+ has been running/);
});

test("a killed run frees its turn, and nothing it started is left", async () => {
  const port = await freePort();
  // Like Playwright, which starts the site's server in its own process group.
  const server = `${write("server", "process.pid")} setInterval(() => {}, 1000)`;
  const killed = start(
    port,
    `require("child_process").spawn(process.execPath, ["-e", ${JSON.stringify(server)}], { detached: true, stdio: "ignore" });
     ${write("command", "process.pid")} setInterval(() => {}, 1000)`,
  );
  await until(() => existsSync(file("server")) && existsSync(file("command")), "the run to start its server");
  await sleep(2500); // The keeper looks for new processes about once a second.
  const next = start(port, write("next", `1`));
  await until(() => next.messages.includes("Waiting"), "the next run to wait");
  killed.child.kill("SIGKILL");

  assert.equal(await next.ended, 0);
  assert.equal(isRunning(read("command")), false);
  assert.equal(isRunning(read("server")), false);
});

test("SIGTERM stops the command", async () => {
  const port = await freePort();
  const run = start(port, `${write("stopped", "process.pid")} setInterval(() => {}, 1000)`);
  await until(() => existsSync(file("stopped")), "the run");
  run.child.kill("SIGTERM");
  assert.equal(await run.ended, 143);
  assert.equal(isRunning(read("stopped")), false);
});

test("on GitHub, and inside a turn, it doesn't wait", async () => {
  const port = await freePort();
  const first = start(port, `${write("holding", "1")} setInterval(() => {}, 1000)`);
  await until(() => existsSync(file("holding")), "the first run");
  const runs = [start(port, "", { CI: "true" }), start(port, "", { ONE_AT_A_TIME_TURN: "1" })];
  assert.deepEqual(await Promise.all(runs.map((run) => run.ended)), [0, 0]);
  first.child.kill("SIGTERM");
  await first.ended;
});
