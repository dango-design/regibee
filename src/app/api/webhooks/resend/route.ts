import { NextResponse } from "next/server";
import { Resend } from "resend";
import { deliveryChange, replyEmailChange } from "@/lib/email-tracking";
import { recordDelivery, recordReplyEmailDelivery } from "@/lib/email-tracking-server";

export const dynamic = "force-dynamic";

// Resend calls this when an email is delivered, bounces, fails, is
// suppressed or is opened. For a guest's invitation or reminder, and for an
// email about replies to a comment, it records how the email went (src/lib/email-tracking.ts). Resend signs each call with the webhook's
// signing secret, set in Vercel as RESEND_WEBHOOK_SECRET. Without it, nothing
// runs. "Running Regibee" in CLAUDE.md says how to set up the webhook.
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "RESEND_WEBHOOK_SECRET isn't set" }, { status: 503 });

  const payload = await request.text();
  let event: unknown;
  try {
    // Checks the signature and its time with Svix, which Resend uses. It
    // doesn't call Resend's API, so it needs no real API key.
    event = new Resend(process.env.RESEND_API_KEY || "re_unused").webhooks.verify({
      payload,
      headers: {
        id: request.headers.get("svix-id") ?? "",
        timestamp: request.headers.get("svix-timestamp") ?? "",
        signature: request.headers.get("svix-signature") ?? "",
      },
      webhookSecret: secret,
    });
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const change = deliveryChange(event);
  if (change) await recordDelivery(change);
  // An email to a guest about replies is both: its bounce counts against the
  // guest's address above.
  const reply = replyEmailChange(event);
  if (reply) await recordReplyEmailDelivery(reply);
  // Every other event, and every other email, is accepted and skipped, so
  // Resend doesn't retry it.
  return NextResponse.json({ ok: true });
}
