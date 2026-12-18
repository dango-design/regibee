import { NextResponse, type NextRequest } from "next/server";
import { processGiftReservations } from "@/lib/gift-reservations-server";
import { processDueSends } from "@/lib/event-sends-server";
import { processEventHolds } from "@/lib/event-holds-server";
import { processReminderRetries } from "@/lib/event-reminders-server";
import { processWaitingReplies } from "@/lib/comment-replies-server";
import { processDueHeldEmails } from "@/lib/held-emails-server";

export const dynamic = "force-dynamic";

// A pg_cron job in Supabase calls this every hour
// (20261201233703_gift_hold_hours.sql): it releases gift reservations that ran
// out and sends each one's reminder. Holds can be as short as 12 hours, too
// short for the daily Vercel cron alone. It also sends hosts' scheduled
// emails to guests that are due, and any send to go now whose page closed
// before it went (processDueSends in src/lib/event-sends-server.ts), and
// hosts' messages and change notices whose page closed during the undo wait
// (processDueHeldEmails in src/lib/held-emails-server.ts), and
// automatic event reminders that Resend refused earlier (processReminderRetries
// in src/lib/event-reminders-server.ts), and replies to guests' comments that
// waited for their once-a-day email (processWaitingReplies in
// src/lib/comment-replies-server.ts). Last, it
// holds lists for events that hide gifts, reveals gifts the day after an event
// and ends the holds (processEventHolds in src/lib/event-holds-server.ts). The
// job sends CRON_SECRET as a bearer token, so without it nothing runs.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET isn't set" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const [gifts, sends, held, holds, reminders, replies] = await Promise.all([
    processGiftReservations(),
    processDueSends(),
    processDueHeldEmails().catch((err) => {
      console.error("[cron] Failed to send held messages:", err);
      return null;
    }),
    processEventHolds().catch((err) => {
      console.error("[cron] Failed to process event holds:", err);
      return null;
    }),
    processReminderRetries().catch((err) => {
      console.error("[cron] Failed to retry event reminders:", err);
      return null;
    }),
    processWaitingReplies().catch((err) => {
      console.error("[cron] Failed to email replies to comments:", err);
      return null;
    }),
  ]);
  return NextResponse.json({ ...gifts, sends, held, holds, reminders, replies });
}
