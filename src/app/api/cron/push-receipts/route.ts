import { NextResponse, type NextRequest } from "next/server";
import { checkPushReceipts } from "@/lib/push-server";

export const dynamic = "force-dynamic";

// A pg_cron job in Supabase calls this every 15 minutes
// (supabase/migrations/20261207081433_push_sends.sql), as it does
// /api/cron/auth-emails. It sends CRON_SECRET as a bearer token.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET isn't set" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await checkPushReceipts();
  return NextResponse.json(result);
}
