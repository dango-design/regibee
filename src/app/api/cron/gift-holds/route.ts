import { NextResponse, type NextRequest } from "next/server";
import { processGiftReservations } from "@/lib/gift-reservations-server";

export const dynamic = "force-dynamic";

// A pg_cron job in Supabase calls this every hour
// (20261201233703_gift_hold_hours.sql): it releases gift reservations that ran
// out and sends each one's reminder. Holds can be as short as 12 hours, too
// short for the daily Vercel cron alone. The job sends CRON_SECRET as a bearer
// token, so without it nothing runs.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET isn't set" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await processGiftReservations());
}
