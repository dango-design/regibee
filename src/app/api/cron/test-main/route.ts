import { NextResponse, type NextRequest } from "next/server";
import { sendEmail } from "@/lib/mailer";
import { mainTestsAlert, startMainTests } from "@/lib/main-tests";
import { alertRecipients } from "@/lib/site-alerts";

export const dynamic = "force-dynamic";

// Vercel Cron calls this once a day (see vercel.json), at 12:00 UTC: 4am in
// California, 5am in summer, and up to an hour later on the Hobby plan. It
// starts the end-to-end tests on main (src/lib/main-tests.ts). Vercel sends the
// CRON_SECRET env var as a bearer token, so without it nothing runs.
// GITHUB_TESTS_TOKEN is set in production only, so no other copy of the site
// can start them.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET isn't set" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const token = process.env.GITHUB_TESTS_TOKEN;
  if (!token) {
    return NextResponse.json({ error: "GITHUB_TESTS_TOKEN isn't set" }, { status: 503 });
  }

  const problem = await startMainTests(token);
  if (!problem) return NextResponse.json({ started: true });

  // Nothing else shows that the token expired, so this emails every day until
  // it's replaced.
  console.error(`[test-main] The tests on main didn't start: ${problem}`);
  const to = alertRecipients(process.env.ALERT_EMAIL);
  if (to.length > 0) {
    await sendEmail({ from: "Regibee <notifications@regibee.com>", to, ...mainTestsAlert(problem) });
  }
  return NextResponse.json({ started: false, error: problem }, { status: 502 });
}
