import { NextResponse, type NextRequest } from "next/server";
import { processGiftReservations } from "@/lib/gift-reservations-server";
import { processGiftDigests, processThanksReminders } from "@/lib/gift-digest-server";
import { clearOldAddressHashes } from "@/lib/email-budget";
import { processEventHolds } from "@/lib/event-holds-server";
import { clearOldReports } from "@/lib/reports-server";

export const dynamic = "force-dynamic";

// Vercel Cron calls this once a day (see vercel.json): it releases gift
// reservations that ran out, and sends the daily gift summaries and thank-you
// reminders (src/lib/gift-digest-server.ts). It also holds lists for events
// that hide gifts, reveals gifts the day after an event and ends the holds
// (src/lib/event-holds-server.ts), and clears the address hashes that limit
// visitors' emails (src/lib/email-budget.ts). It forgets signed-out
// reporters' addresses after a day and deletes reports after a year
// (src/lib/reports-server.ts). The hourly /api/cron/gift-holds releases
// reservations and runs the holds too, so those two only matter here if that
// job isn't set up. Vercel sends the CRON_SECRET env var as a bearer token, so
// without it nothing runs.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET isn't set" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // The jobs don't depend on each other, so one failing doesn't stop the others.
  const [reservations, digests, thanks, holds] = await Promise.all([
    processGiftReservations(),
    processGiftDigests().catch((err) => {
      console.error("[cron] Failed to send daily gift summaries:", err);
      return { digests: 0 };
    }),
    processThanksReminders().catch((err) => {
      console.error("[cron] Failed to send thank-you reminders:", err);
      return { thanks: 0 };
    }),
    processEventHolds().catch((err) => {
      console.error("[cron] Failed to process event holds:", err);
      return null;
    }),
    clearOldAddressHashes(),
    clearOldReports(),
  ]);
  return NextResponse.json({ ...reservations, ...digests, ...thanks, holds });
}
