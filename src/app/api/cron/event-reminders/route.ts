import { NextResponse, type NextRequest } from "next/server";
import { processEventReminders, processExchangeReminders, processRsvpReminders } from "@/lib/event-reminders-server";
import { processDueSends } from "@/lib/event-sends-server";
import { processPlanEmails } from "@/lib/plan-email-server";

export const dynamic = "force-dynamic";

// Vercel Cron calls this once a day (see vercel.json) to email everyone going
// to tomorrow's events, remind guests who haven't replied, and remind Secret
// Santas to get their gift (src/lib/event-reminders-server.ts). On Mondays it
// emails hosts what's due that week on their plan
// (src/lib/plan-email-server.ts). It also sends hosts' scheduled emails that are due, in case the hourly job in Supabase
// isn't set up (processDueSends). Vercel sends the CRON_SECRET env var as a
// bearer token, so without it nothing runs.
//
// ?plans_at=2027-03-01T15:00:00Z sends only the hosts' weekly planning emails,
// as of that time. It's for sending a Monday the job missed, and for the tests,
// which can't wait for one.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET isn't set" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const plansAt = request.nextUrl.searchParams.get("plans_at");
  if (plansAt !== null) {
    const at = new Date(plansAt);
    if (Number.isNaN(at.getTime())) return NextResponse.json({ error: "plans_at isn't a date" }, { status: 400 });
    return NextResponse.json({ planning: await processPlanEmails(at) });
  }

  // The jobs don't depend on each other, so one failing doesn't stop the others.
  const failed = (job: string) => (err: unknown) => {
    console.error(`[cron] Failed to send ${job}:`, err);
    return { events: 0, emails: 0 };
  };
  const [dayBefore, rsvp, exchange, planning, sends] = await Promise.all([
    processEventReminders().catch(failed("day-before reminders")),
    processRsvpReminders().catch(failed("RSVP reminders")),
    processExchangeReminders().catch(failed("gift exchange reminders")),
    processPlanEmails().catch(failed("weekly planning emails")),
    processDueSends().catch((err) => {
      console.error("[cron] Failed to send scheduled emails:", err);
      return { sends: 0, emails: 0 };
    }),
  ]);
  return NextResponse.json({ ...dayBefore, rsvp, exchange, planning, sends });
}
