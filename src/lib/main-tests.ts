// Starts the end-to-end tests on main once a day, from /api/cron/test-main.
//
// A merge tests main too, but at most once an hour (.github/workflows/e2e.yml),
// so the last merges of a day can go untested. GitHub's own schedule can't
// catch them: it starts this repository's runs 11 to 21 hours late. A run
// started by a request, like this one, starts right away.
//
// This file imports only the emails' font, so its tests run without the server.

import { withEmailFont } from "./email-font.ts";

const WORKFLOW = "https://github.com/dango-design/regibee/actions/workflows/e2e.yml";
const DISPATCH_URL =
  "https://api.github.com/repos/dango-design/regibee/actions/workflows/e2e.yml/dispatches";

/** What went wrong when GitHub didn't start the tests, or null when it did. */
export async function startMainTests(token: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  try {
    const response = await fetcher(DISPATCH_URL, {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ ref: "main" }),
      signal: AbortSignal.timeout(20_000),
    });
    return response.ok ? null : `GitHub answered ${response.status}`;
  } catch {
    return "GitHub couldn't be reached";
  }
}

/** The email to ALERT_EMAIL when the tests didn't start. */
export function mainTestsAlert(problem: string): { subject: string; html: string } {
  return {
    subject: "Regibee's daily tests didn't start",
    html: withEmailFont(
      [
        `<p>Regibee asks GitHub to run the end-to-end tests on main every day at about 4am Pacific. Today they didn't start: ${problem}.</p>`,
        `<p>If it says 401, the GitHub token has expired or was deleted. Make a new one and put it in GITHUB_TESTS_TOKEN in Vercel, then redeploy. ` +
          `The steps are under "The daily test of main" in e2e/README.md.</p>`,
        `<p>To run the tests now, open <a href="${WORKFLOW}">End-to-end tests</a> on GitHub and choose Run workflow.</p>`,
      ].join("\n"),
    ),
  };
}
