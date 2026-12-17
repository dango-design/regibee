import { NextResponse, type NextRequest } from "next/server";
import { checkAuthEmails } from "@/lib/auth-email-alert-server";
import { checkBasicEmails } from "@/lib/basic-email-alert-server";

export const dynamic = "force-dynamic";

// A pg_cron job in Supabase calls this every 5 minutes
// (supabase/migrations/20261116074313_auth_email_alerts.sql). Vercel Cron
// isn't used because, on Vercel's Hobby plan, it runs a job once a day at
// most. The job sends CRON_SECRET as a bearer token, as Vercel Cron does.
//
// It checks two counts that can bring a warning to ALERT_EMAIL: the account
// emails Supabase sent this hour, and the emails basic accounts sent today.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET isn't set" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Both run even when one fails.
  const [authEmails, basicEmails] = await Promise.allSettled([checkAuthEmails(), checkBasicEmails()]);
  if (authEmails.status === "rejected" || basicEmails.status === "rejected") {
    for (const check of [authEmails, basicEmails]) {
      if (check.status === "rejected") console.error("[site-alerts] A check failed:", check.reason);
    }
    return NextResponse.json({ error: "A check failed" }, { status: 500 });
  }
  return NextResponse.json({ ...authEmails.value, basicEmails: basicEmails.value });
}
