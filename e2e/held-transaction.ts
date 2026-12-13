// Holds a transaction open in the local database, so a test can make a
// request wait at one point while something else happens. It runs psql inside
// the local Supabase container, as e2e/db.sh does, so it can't reach
// production.

import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { expect } from "@playwright/test";

const PSQL = ["supabase_db_regibee", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"];

/**
 * Runs the SQL in a transaction and leaves it open, with its locks held,
 * until `commit`. `waitForBlocked` waits until another query is waiting for it.
 * Commit it in a `finally`, so a failed test doesn't leave the locks behind.
 */
export async function holdTransaction(sql: string) {
  const psql = spawn("docker", ["exec", "-i", ...PSQL], { stdio: ["pipe", "pipe", "pipe"] });
  const closed = once(psql, "close");
  let output = "";
  let errors = "";
  psql.stdout.on("data", (chunk) => (output += chunk));
  psql.stderr.on("data", (chunk) => (errors += chunk));
  psql.stdin.write(`begin;\n${sql};\nselect 'held by ' || pg_backend_pid();\n`);

  const heldBy = () => output.match(/held by (\d+)/)?.[1];
  await expect.poll(() => heldBy() ?? errors, { message: "the transaction to start" }).toMatch(/^\d+$/);
  const pid = heldBy();

  let committed = false;
  return {
    async waitForBlocked() {
      const blocked = `select count(*) from pg_stat_activity where ${pid} = any(pg_blocking_pids(pid))`;
      await expect
        .poll(() => Number(execFileSync("docker", ["exec", ...PSQL, "-c", blocked], { encoding: "utf8" })), {
          message: "a query to wait for the transaction",
        })
        .toBeGreaterThan(0);
    },
    async commit() {
      if (committed) return;
      committed = true;
      psql.stdin.end("commit;\n");
      const [code] = await closed;
      if (code !== 0) throw new Error(`The held transaction failed: ${errors}`);
    },
  };
}
