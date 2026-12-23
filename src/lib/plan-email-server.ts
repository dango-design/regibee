// Server-only: the weekly planning email. The daily event job
// (/api/cron/event-reminders) runs it. On a Monday before the party, each
// host who can change the plan gets everyone's to-dos that are past due or due
// by Sunday. A week with nothing due sends nothing. What it says is worked out
// in src/lib/plan-week.ts.
//
// - Only hosts get it, never guests or helpers: they don't see the plan.
// - Each account can turn it off on the Account page (profiles.plan_emails).
// - Hidden Planning tabs, cancelled events and suspended accounts send none.
// - It goes to the hosts' own addresses, so it counts against no allowance.

import { getEventGuests, getEventHosts, getEventRegistries, getSignupSheet } from "@/lib/events-server";
import { FROM } from "@/lib/email-senders";
import { canPlan } from "@/lib/event-host-roles";
import { planWeekHtml } from "@/lib/event-email-templates";
import type { EventDetails } from "@/lib/events";
import { getSavedPlan, loadEventPlan } from "@/lib/event-planning-server";
import { hostPlanning } from "@/lib/host-todos";
import { sendEmail } from "@/lib/mailer";
import { planMonday, planWeek, planWeekSubject } from "@/lib/plan-week";
import { signupRowsForHost } from "@/lib/signups";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { withoutSuspended } from "@/lib/suspensions-server";

const TEST_RECIPIENT_OVERRIDE = process.env.RESEND_TEST_RECIPIENT;
const SETTINGS_PATH = "/dashboard/account#plan-emails";

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}

/** The hosts whose account has the email on. */
async function hostsWhoWantIt<T extends { userId: string }>(hosts: T[]): Promise<T[]> {
  if (hosts.length === 0) return [];
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .in("id", hosts.map((host) => host.userId))
    .eq("plan_emails", true);
  if (error) throw new Error(`Couldn't read who wants the weekly planning email: ${error.message}`);
  const wants = new Set((data ?? []).map((row) => row.id as string));
  return withoutSuspended(hosts.filter((host) => wants.has(host.userId)), (host) => host.userId);
}

export async function processPlanEmails(now: Date = new Date()): Promise<{ events: number; emails: number }> {
  const result = { events: 0, emails: 0 };
  // Monday somewhere is Sunday, Monday or Tuesday in UTC. planMonday settles it in the event's zone.
  if (now.getUTCDay() > 2) return result;

  // The soonest parties first. Supabase's API returns at most 1,000 rows, so
  // with more plans than that, the ones furthest off would wait.
  const { data, error } = await supabaseAdmin
    .from("events")
    .select("*, event_plans!event_plans_event_id_fkey!inner(hidden, todos_emailed_for)")
    .is("cancelled_at", null)
    .eq("event_plans.hidden", false)
    .gte("event_date", now.toISOString().slice(0, 10))
    .order("event_date");
  if (error) throw new Error(`Couldn't read the plans: ${error.message}`);

  const events = await withoutSuspended((data ?? []) as unknown as EventDetails[], (event) => event.owner_id);
  for (const event of events) {
    const monday = planMonday(event, now);
    if (!monday) continue;
    try {
      const sent = await emailHosts(event, monday);
      if (sent > 0) {
        result.events += 1;
        result.emails += sent;
      }
    } catch (err) {
      // One event's plan failing doesn't stop the others.
      console.error("[plan email] Failed to send an event's weekly email:", err);
    }
  }
  return result;
}

/** Emails one event's hosts about the week that starts on `monday`. Returns how many got it. */
async function emailHosts(event: EventDetails, monday: string): Promise<number> {
  const saved = await getSavedPlan(event.id);
  if (!saved || saved.hidden || !saved.rows.some((row) => row.kind === "todo")) return 0;

  const hosts = await getEventHosts(event);
  const readers = await hostsWhoWantIt(hosts.filter((host) => canPlan(host.role)));
  if (readers.length === 0) return 0;

  const [guests, registries, signupSheet] = await Promise.all([
    getEventGuests(event.id),
    getEventRegistries(event.id),
    getSignupSheet(event.id),
  ]);
  const page = await loadEventPlan(event.id, saved, { hosts, guests, signupSheet });
  // Of the lists, a plan's to-dos only need to know whether there are any.
  const planning = hostPlanning({ event, plan: page, guests, registries: registries.map(() => ({})), hosts, viewerId: event.owner_id });
  if (!planning) return 0;
  const signupRows = (signupSheet ? signupRowsForHost(signupSheet, guests) : []).map((row) => ({
    id: row.id,
    names: row.claims.map((claim) => claim.name),
  }));

  const weekFor = (userId: string) =>
    planWeek({
      plan: planning.plan,
      facts: planning.facts,
      people: page.people,
      hosts: hosts.map((host) => host.userId),
      me: userId,
      signupRows,
      eventDate: event.event_date!,
      monday,
    });
  // What's due is the same for every host. Only the words for whose it is differ.
  if (!weekFor(readers[0].userId)) return 0;

  // Claim the week first, so two runs can't both send it.
  const { data: claimed, error } = await supabaseAdmin
    .from("event_plans")
    .update({ todos_emailed_for: monday })
    .eq("event_id", event.id)
    .or(`todos_emailed_for.is.null,todos_emailed_for.neq.${monday}`)
    .select("event_id");
  if (error) throw new Error(`Couldn't claim the week: ${error.message}`);
  if (!claimed || claimed.length === 0) return 0;

  let sent = 0;
  for (const host of readers) {
    const week = weekFor(host.userId);
    if (!week) continue;
    try {
      const { data: account } = await supabaseAdmin.auth.admin.getUserById(host.userId);
      const email = account.user?.email;
      if (!email) continue;
      const settingsUrl = `${siteUrl()}${SETTINGS_PATH}`;
      await sendEmail({
        from: FROM,
        to: TEST_RECIPIENT_OVERRIDE || email,
        subject: planWeekSubject(event.title, week),
        headers: { "List-Unsubscribe": `<${settingsUrl}>` },
        html: planWeekHtml({
          eventTitle: event.title,
          week,
          todosUrl: `${siteUrl()}/dashboard/events/${event.id}?tab=planning&part=todos`,
          settingsUrl,
        }),
      });
      sent += 1;
    } catch (err) {
      console.error("[plan email] Failed to email a host:", err);
    }
  }
  return sent;
}
