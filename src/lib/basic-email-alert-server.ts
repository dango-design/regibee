import { supabaseAdmin } from "./supabase-admin";
import { sendEmail } from "./mailer";
import { BASIC_SITE_DAILY_EMAILS } from "./account-levels";
import {
  ALERT_TIME_ZONE,
  basicEmailAlert,
  basicEmailAlertAt,
  basicEmailAlertKind,
  basicEmailAlertKindsFrom,
} from "./basic-email-alert";
import { zonedTimeToUtc } from "./events";
import { alertRecipients } from "./site-alerts";

const FROM = "Regibee <notifications@regibee.com>";

/** The last midnight in ALERT_TIME_ZONE. */
function startOfDay(now: Date): string {
  // en-CA writes a date as 2026-12-16.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: ALERT_TIME_ZONE }).format(now);
  return zonedTimeToUtc(today, "00:00", ALERT_TIME_ZONE).toISOString();
}

/**
 * Run every 5 minutes by /api/cron/auth-emails. Counts the emails basic
 * accounts sent today, and emails ALERT_EMAIL when the total reaches one of
 * BASIC_EMAIL_ALERTS, once a day for each. A number first reached in the last
 * few minutes before midnight can be missed, since the next run counts a new day.
 */
export async function checkBasicEmails(now = new Date()) {
  const since = startOfDay(now);
  const { data: sends, error } = await supabaseAdmin
    .from("email_sends")
    .select("user_id, emails")
    .eq("level", "basic")
    .gte("sent_at", since);
  if (error) throw new Error(`Couldn't count basic accounts' emails: ${error.message}`);

  const emails = sends.reduce((sum, send) => sum + (send.emails as number), 0);
  const at = basicEmailAlertAt(emails);
  const result = { emails, alertAt: at, sent: false };
  if (at === null) return result;

  const to = alertRecipients(process.env.ALERT_EMAIL);
  if (to.length === 0) {
    console.warn(`[basic-emails] Basic accounts sent ${emails} emails today, and ALERT_EMAIL isn't set`);
    return result;
  }

  const { data: earlier, error: readError } = await supabaseAdmin
    .from("site_alerts")
    .select("id")
    .in("kind", basicEmailAlertKindsFrom(at))
    .gte("sent_at", since)
    .limit(1);
  if (readError) throw new Error(`Couldn't read site_alerts: ${readError.message}`);
  if (earlier.length > 0) return result;

  // Logged before it's sent, so a run that overlaps this one doesn't send it too.
  const { data: row, error: insertError } = await supabaseAdmin
    .from("site_alerts")
    .insert({ kind: basicEmailAlertKind(at) })
    .select("id")
    .single();
  if (insertError) throw new Error(`Couldn't log the alert: ${insertError.message}`);

  try {
    // A deleted account's sends have no user_id, and count as one account.
    const accounts = new Set(sends.map((send) => send.user_id)).size;
    await sendEmail({ from: FROM, to, ...basicEmailAlert({ emails, accounts, limit: BASIC_SITE_DAILY_EMAILS }) });
  } catch (sendError) {
    // Not sent, so the next run tries again.
    await supabaseAdmin.from("site_alerts").delete().eq("id", row.id);
    throw sendError;
  }
  return { ...result, sent: true };
}
