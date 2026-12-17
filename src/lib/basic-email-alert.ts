// Tells whoever runs the site how many emails basic accounts sent today, so a
// sudden rise is noticed before they reach the limit they share
// (BASIC_SITE_DAILY_EMAILS in account-levels.ts). It counts email_sends: emails
// to addresses someone typed in, such as invitations.
//
// The job that checks account emails every 5 minutes checks this too
// (/api/cron/auth-emails). This file decides when and what to send. It imports
// only the emails' layout, so its tests run without the server.

import { emailLayout } from "./email-font.ts";

/** An email goes out when the day's total reaches each of these. */
export const BASIC_EMAIL_ALERTS = [1, 10, 100, 200] as const;

/** The days are counted in this time zone, from midnight to midnight. */
export const ALERT_TIME_ZONE = "America/Los_Angeles";

/** The highest of BASIC_EMAIL_ALERTS the day's total has reached, or null. */
export function basicEmailAlertAt(emails: number): number | null {
  return BASIC_EMAIL_ALERTS.findLast((at) => emails >= at) ?? null;
}

/** How the alert at this number is logged in site_alerts. */
export function basicEmailAlertKind(at: number): string {
  return `basic-emails-${at}`;
}

/**
 * The alerts that make the one at this number unnecessary: itself and every
 * higher one. A send of 60 emails passes 1 and 10 at once, and one email is enough.
 */
export function basicEmailAlertKindsFrom(at: number): string[] {
  return BASIC_EMAIL_ALERTS.filter((other) => other >= at).map(basicEmailAlertKind);
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function basicEmailAlert(opts: {
  /** Emails basic accounts sent today. */
  emails: number;
  /** How many accounts sent them. */
  accounts: number;
  /** How many basic accounts together can send in 24 hours. */
  limit: number;
}): { subject: string; html: string } {
  const { emails, accounts, limit } = opts;
  const sent = count(emails, "email", "emails");
  const next = BASIC_EMAIL_ALERTS.find((at) => at > emails);
  return {
    subject: `Regibee's basic accounts sent ${sent} today`,
    html: emailLayout({
      preheader: `From ${count(accounts, "account", "accounts")}. The limit is ${limit} in 24 hours.`,
      heading: `Basic accounts sent ${sent} today`,
      body: [
        `<p style="margin:0 0 12px;">They came from ${count(accounts, "account", "accounts")}. All basic accounts together can send ${limit} in 24 hours.</p>`,
        `<p style="margin:0;">These are emails to addresses someone typed in, such as invitations and reminders. Star accounts aren't counted.</p>`,
      ].join("\n"),
      footer: next
        ? `The next of these comes if they reach ${next} today. The count starts over at midnight Pacific.`
        : "This is the last of these today. The count starts over at midnight Pacific.",
    }),
  };
}
