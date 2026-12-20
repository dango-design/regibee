// Runs a command when no other worktree on this computer is running one of
// these heavy commands, and waits for a turn otherwise:
//
//   node scripts/one-at-a-time.mjs playwright test --config e2e/playwright.config.ts
//
// Several Claude sessions can work on this computer at once, each in its own
// worktree. Two test runs at the same time slow each other down until the tests
// hit their 60 second limit, and they share one port and one local database.
//
// How it works: before the command starts, this script starts a keeper, a small
// separate process that listens on port 3199. Only one process can listen on a
// port, so whoever has the port has the turn. The others connect to it to ask
// who's running, and stay connected, so they notice at once when it ends.
//
// The turn can't get stuck. The keeper ends when this script does, whether it
// finished, crashed or was killed, and macOS frees the port when the keeper
// ends. Before it goes, the keeper stops whatever the command left behind.
// Playwright, when it's killed outright, leaves the site's server on port 3100,
// which would stop every later run.
//
// On GitHub (CI is set) it just runs the command.

import { execFile, spawn } from "node:child_process";
import net from "node:net";
import { constants } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const HOST = "127.0.0.1";
// The unit tests use another port, so they don't wait for a real run.
const PORT = Number(process.env.ONE_AT_A_TIME_PORT) || 3199;
// Tells commands started inside a turn that they already have it.
// e2e/playwright.config.ts checks it too.
const HAS_TURN = "ONE_AT_A_TIME_TURN";

const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];
const log = (message) => console.error(`[one at a time] ${message}`);

function ago(since) {
  const seconds = Math.max(0, Math.round((Date.now() - since) / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

// ---------- The keeper ----------

/** Every running process, as pid -> { parent, started }. */
function processes() {
  return new Promise((resolve) => {
    execFile("ps", ["-Ao", "pid=,ppid=,lstart="], { maxBuffer: 16 * 1024 * 1024 }, (_error, output = "") => {
      const found = new Map();
      for (const line of output.split("\n")) {
        const match = /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(line);
        if (match) found.set(Number(match[1]), { parent: Number(match[2]), started: match[3] });
      }
      resolve(found);
    });
  });
}

async function keep(holder) {
  const waiting = new Set();
  const server = net.createServer((socket) => {
    socket.on("error", () => {});
    socket.on("close", () => waiting.delete(socket));
    socket.write(`${JSON.stringify({ ...holder, ahead: waiting.size })}\n`);
    waiting.add(socket);
  });
  server.on("error", () => process.exit(1)); // Someone else has the turn.
  await new Promise((resolve) => server.listen(PORT, HOST, resolve));

  let over = false;
  process.stdin.on("error", () => {}).on("close", () => (over = true)).resume();
  process.stdout.on("error", () => {});
  process.stdout.write("ready\n");

  // Remember everything the command starts. Once its parent is dead, there's
  // no way to tell that a process came from this run.
  const ours = new Map([[holder.pid, null]]);
  const look = async () => {
    const running = await processes();
    for (let size = -1; size !== ours.size; ) {
      size = ours.size;
      for (const [pid, { parent, started }] of running) {
        if (pid !== process.pid && ours.has(parent) && !ours.has(pid)) ours.set(pid, started);
      }
    }
    // A process that's gone is forgotten, so a new one that gets its number
    // isn't taken for ours.
    for (const [pid, started] of ours) {
      if (pid !== holder.pid && running.get(pid)?.started !== started) ours.delete(pid);
    }
  };
  while (!over) {
    await look();
    for (let i = 0; i < 10 && !over; i++) await sleep(100);
  }

  // Ask what's left to stop, then insist after 5 seconds.
  const end = Date.now();
  for (;;) {
    await look();
    ours.delete(holder.pid);
    if (ours.size === 0) break;
    for (const pid of ours.keys()) {
      try {
        process.kill(pid, Date.now() - end > 5000 ? "SIGKILL" : "SIGTERM");
      } catch {
        // It ended by itself.
      }
    }
    await sleep(500);
  }
  process.exit(0);
}

// ---------- The command's side ----------

/**
 * Waits while another run has the turn. Returns at once when none has. Gives
 * whether there was another run.
 */
function waitForOther() {
  return new Promise((resolve) => {
    let holder;
    let text = "";
    // A keeper answers at once, or within seconds on a busy computer.
    let timer = setTimeout(() => socket.destroy(), 30_000);
    const socket = net.connect(PORT, HOST);
    const say = () => {
      const { worktree, command, since, ahead } = holder;
      const line = ahead ? ` ${ahead} more waiting before this one.` : "";
      log(`Waiting. ${worktree} has been running "${command}" for ${ago(since)}.${line}`);
    };
    socket.setEncoding("utf8");
    socket.on("error", () => {});
    socket.on("data", (data) => {
      text += data;
      if (holder || !text.includes("\n")) return;
      holder = JSON.parse(text);
      clearTimeout(timer);
      say();
      timer = setInterval(say, 60_000);
    });
    socket.on("close", async () => {
      clearInterval(timer);
      // Those who waited longest try first.
      if (holder) await sleep(holder.ahead * 500);
      resolve(!!holder);
    });
  });
}

/** Starts the keeper. Returns it, or null when another run was quicker. */
function takeTurn(command) {
  const holder = {
    pid: process.pid,
    worktree: path.basename(process.cwd()),
    command,
    since: Date.now(),
  };
  // Detached, so Ctrl+C or a killed process group doesn't take it along.
  const keeper = spawn(process.execPath, [fileURLToPath(import.meta.url), "--keep", JSON.stringify(holder)], {
    detached: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  keeper.stdin.on("error", () => {});
  return new Promise((resolve) => {
    keeper.stdout.once("data", () => resolve(keeper));
    keeper.once("exit", () => resolve(null));
    keeper.once("error", () => resolve(null));
  });
}

/** Runs the command and ends this process the way the command ended. */
function run(command, args, keeper) {
  const child = spawn(command, args, { stdio: "inherit", env: { ...process.env, [HAS_TURN]: "1" } });
  // Ctrl+C in a terminal reaches the command by itself, and a second one makes
  // Playwright quit without cleaning up. Other signals reach only this process.
  for (const signal of SIGNALS) {
    process.on(signal, () => {
      if (signal !== "SIGINT" || !process.stdin.isTTY) child.kill(signal);
    });
  }

  // When npm is killed outright, nobody is left to read the result.
  const parent = process.ppid;
  const watch = setInterval(() => process.ppid !== parent && child.kill("SIGTERM"), 1000);

  const finish = async (code) => {
    clearInterval(watch);
    if (keeper && keeper.exitCode === null && keeper.signalCode === null) {
      const gone = new Promise((resolve) => keeper.once("exit", resolve));
      keeper.stdin.end();
      await gone;
    }
    process.exit(code);
  };
  child.on("error", (error) => {
    log(`Couldn't start ${command}: ${error.message}`);
    finish(127);
  });
  child.on("exit", (code, signal) => finish(code ?? 128 + constants.signals[signal]));
}

async function main([command, ...args]) {
  if (!command) {
    log("Usage: node scripts/one-at-a-time.mjs <command> [arguments]");
    process.exit(2);
  }
  if (process.env.CI || process.env[HAS_TURN]) return run(command, args);

  const script = process.env.npm_lifecycle_event;
  const label = script ? `npm run ${script}` : [command, ...args].join(" ");
  const started = Date.now();
  const parent = process.ppid;
  // Stop waiting when whoever started this is gone.
  const watch = setInterval(() => process.ppid !== parent && process.exit(1), 1000);

  let keeper = null;
  for (let failures = 0; !keeper; ) {
    if (await waitForOther()) failures = 0;
    keeper = await takeTurn(label);
    if (keeper) break;
    if (++failures === 10) {
      log(`Couldn't get a turn. Another program may be using port ${PORT}: lsof -nP -iTCP:${PORT}`);
      process.exit(1);
    }
    await sleep(200);
  }
  clearInterval(watch);
  if (Date.now() - started > 3000) log(`Starting, after waiting ${ago(started)}.`);
  run(command, args, keeper);
}

if (process.argv[2] === "--keep") await keep(JSON.parse(process.argv[3]));
else await main(process.argv.slice(2));
