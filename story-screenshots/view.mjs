// npm run screenshots:view
//
// Opens the report from the Story screenshots check in your browser. It shows
// each story that changed: the accepted picture, the new one and the
// difference. GitHub only offers the report as a zip, so this downloads it into
// playwright-report/story-screenshots-github, which git ignores. Needs the gh
// CLI.
//
//   npm run screenshots:view              the newest report for the branch you are on
//   npm run screenshots:view -- --run ID  the report from a run you name
//
// A run has a report only when the check failed, and GitHub keeps it for 7 days.

import { execFileSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const reportDir = path.join(root, "playwright-report", "story-screenshots-github");
const WORKFLOW = "story-screenshots.yml";
const ARTIFACT = "story-screenshots-report";

function stop(message) {
  console.error(message);
  process.exit(1);
}
function run(command, args) {
  try {
    return execFileSync(command, args, { encoding: "utf8", cwd: root }).trim();
  } catch (error) {
    // The command has already printed what went wrong.
    stop(error.code === "ENOENT" ? `This needs ${command}, which isn't installed.` : `${command} ${args[0]} failed.`);
  }
}
// gh fills in {owner} and {repo} from the git remote.
const api = (route, ...params) =>
  JSON.parse(run("gh", ["api", "--method", "GET", `repos/{owner}/{repo}/actions/${route}`, ...params.flatMap((p) => ["-f", p])]));
const hasReport = (id) => api(`runs/${id}/artifacts`, `name=${ARTIFACT}`).artifacts.some((a) => !a.expired);

const runFlag = process.argv.indexOf("--run");
let runId = runFlag === -1 ? undefined : process.argv[runFlag + 1];
if (runFlag !== -1 && !/^\d+$/.test(runId ?? "")) stop("--run needs a run id, such as --run 123456789.");

if (runId) {
  if (!hasReport(runId)) stop(`Run ${runId} has no report. A run has one only when the check failed, and it is kept for 7 days.`);
} else {
  const branch = run("git", ["branch", "--show-current"]);
  if (!branch) stop("You aren't on a branch. Name a run with --run.");
  // Anyone can open a pull request from a fork, and its branch can have the
  // same name as yours. Leave those runs out.
  const runs = api(`workflows/${WORKFLOW}/runs`, `branch=${branch}`, "per_page=20").workflow_runs.filter(
    (r) => r.head_repository?.id === r.repository.id,
  );
  if (!runs.length) stop(`The Story screenshots check hasn't run on ${branch}. It runs when the branch has a pull request.`);

  const [newest] = runs;
  const withReport = runs.find((r) => r.status === "completed" && r.conclusion === "failure" && hasReport(r.id));
  const state = newest.status === "completed" ? `ended with "${newest.conclusion}"` : "is still running";
  if (!withReport) stop(`No report for ${branch}. Its newest run ${state}: ${newest.html_url}`);
  if (withReport !== newest) console.log(`The newest run ${state} and has no report. This one is from an earlier run.`);

  const head = run("git", ["rev-parse", "HEAD"]);
  const commit = withReport.head_sha.slice(0, 7);
  console.log(`Report for commit ${commit}${withReport.head_sha === head ? "" : `, not the one you are on (${head.slice(0, 7)})`}.`);
  runId = String(withReport.id);
}

rmSync(reportDir, { recursive: true, force: true });
run("gh", ["run", "download", runId, "--name", ARTIFACT, "--dir", reportDir]);

// The report lists every story, so open it with only the failed ones showing.
// That filter is in the part of the address after the #, which macOS's `open`
// can drop from a file's address. This small page goes there instead.
const page = path.join(reportDir, "failed.html");
writeFileSync(page, '<!doctype html><script>location.replace("index.html#?q=s:failed")</script>\n');
console.log(`Opening ${page}`);
const [opener, ...openerArgs] = { darwin: ["open"], win32: ["rundll32", "url.dll,FileProtocolHandler"] }[process.platform] ?? ["xdg-open"];
run(opener, [...openerArgs, pathToFileURL(page).href]);
