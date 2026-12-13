import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  BASIC_SITE_DAILY_EMAILS,
  BASIC_SITE_DAILY_VISITOR_EMAILS,
  DAILY_EMAILS,
  DAILY_EMAILS_TO_ADDRESS,
  DAILY_VISITOR_EMAILS,
  EMAILS_UNAVAILABLE,
  noEmailsLeftMessage,
  type EmailKind,
  type VisitorEmailKind,
} from "@/lib/account-levels";

// Server only. Every email to an address someone typed in goes through here
// first, so one account, or many new ones, can't send a flood of them. So
// does every email a visitor sets off on a list, event or group gift. The
// limits are in account-levels.ts. The database does the counting
// (reserve_emails in 20261116074752_account_levels.sql and
// reserve_visitor_emails in 20261117085323_visitor_email_limits.sql), so two
// sends at once can't both take the last of the allowance.

export interface EmailReservation {
  /** The email_sends row, or null when nothing was taken. */
  id: number | null;
  /** How many emails this send may go to. */
  granted: number;
  /** How many the account could send before this, for messages. */
  left: number;
  /** True when the limit couldn't be checked, so nothing may be sent. */
  failed: boolean;
}

const NOTHING: EmailReservation = { id: null, granted: 0, left: 0, failed: false };

/**
 * Takes up to `wanted` emails from the account's allowance for the last 24
 * hours. With `allOrNothing`, takes all of them or none. If the database
 * can't be asked, nothing is taken and `failed` is set, so an error can't
 * skip the limit.
 */
export async function reserveEmails(
  userId: string,
  kind: EmailKind,
  wanted: number,
  { allOrNothing = false }: { allOrNothing?: boolean } = {},
): Promise<EmailReservation> {
  if (wanted <= 0) return NOTHING;
  const { data, error } = await supabaseAdmin.rpc("reserve_emails", {
    p_user: userId,
    p_kind: kind,
    p_wanted: wanted,
    p_all_or_nothing: allOrNothing,
    p_basic_daily: DAILY_EMAILS.basic,
    p_star_daily: DAILY_EMAILS.star,
    p_basic_site_daily: BASIC_SITE_DAILY_EMAILS,
  });
  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) {
    console.error("[email-budget] Couldn't check the email limit:", error);
    return { ...NOTHING, failed: true };
  }
  return { id: row.reservation ?? null, granted: row.granted ?? 0, left: row.emails_left ?? 0, failed: false };
}

/** The error for a send that got no emails: the limit, or a failed check. */
export function noEmailsMessage(reservation: EmailReservation): string {
  return reservation.failed ? EMAILS_UNAVAILABLE : noEmailsLeftMessage();
}

/**
 * Says how many of `wanted` emails may go out now. For the one email to an
 * address a visitor typed, pass that address as `to`, so it counts against
 * the address's own limit too. Leave it out for a page's owners.
 */
export type EmailAllowance = (wanted: number, to?: string | null) => Promise<number>;

/**
 * An allowance for an email already taken from the page's (or turned down).
 * An action takes the visitor's own confirmation before it answers, so the
 * page can say when none is coming, and the email goes out after.
 */
export function takenAllowance(granted: boolean): EmailAllowance {
  return async (wanted) => (granted ? wanted : 0);
}

/**
 * What's kept of an address a visitor typed, to count its emails: a keyed
 * hash, so the table never holds the address and can't be matched to one
 * without the server's key.
 */
function addressHash(address: string): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to count emails to an address");
  return crypto.createHmac("sha256", key).update(`visitor-email:${address.trim().toLowerCase()}`).digest("base64url");
}

/**
 * The allowance for emails a visitor sets off on a list, event or group gift
 * (see visitor_email_sends in 20261117085323_visitor_email_limits.sql).
 * `pageId` is the list's, event's or group gift's id, and `ownerId` the
 * account that made it, whose level sets the limit. Each call takes what it
 * returns from the page's allowance. If the database can't be asked, it
 * returns 0, so an error can't skip the limit. A send that fails after this
 * still counts; that's rare and only makes the limit a little stricter.
 *
 * An email to an address the visitor typed also has that address's limit
 * (20261213073019_visitor_email_address_limit.sql).
 */
export function visitorEmailAllowance(
  page: { pageId: string; ownerId: string | null },
  kind: VisitorEmailKind,
): EmailAllowance {
  return async (wanted, to) => {
    if (wanted <= 0) return 0;
    const limits = {
      p_page: page.pageId,
      p_owner: page.ownerId,
      p_kind: kind,
      p_basic_daily: DAILY_VISITOR_EMAILS.basic,
      p_star_daily: DAILY_VISITOR_EMAILS.star,
      p_basic_site_daily: BASIC_SITE_DAILY_VISITOR_EMAILS,
    };
    const fromPage = () => supabaseAdmin.rpc("reserve_visitor_emails", { ...limits, p_wanted: wanted });
    let { data, error } = to
      ? await supabaseAdmin.rpc("reserve_visitor_email_to", {
          ...limits,
          p_address_hash: addressHash(to),
          p_address_daily: DAILY_EMAILS_TO_ADDRESS,
        })
      : await fromPage();
    // PGRST202: the migration with the address's limit hasn't run. Keep the
    // page's limit rather than stop every guest's email.
    if (to && error?.code === "PGRST202") ({ data, error } = await fromPage());
    const row = Array.isArray(data) ? data[0] : null;
    if (error || !row) {
      console.error("[email-budget] Couldn't check the visitor email limit:", error);
      return 0;
    }
    const granted = row.granted ?? 0;
    if (granted < wanted) {
      console.warn(`[email-budget] Skipped ${wanted - granted} ${kind} email(s): the page or the address reached today's limit.`);
    }
    return granted;
  };
}

/** Forgets which address each email went to once its day is over. Run daily. */
export async function clearOldAddressHashes(now = new Date()): Promise<void> {
  const { error } = await supabaseAdmin
    .from("visitor_email_sends")
    .update({ address_hash: null })
    .not("address_hash", "is", null)
    .lt("sent_at", new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString());
  if (error) console.error("[email-budget] Couldn't clear old address hashes:", error);
}

/**
 * Lowers a reservation to the number of emails that actually went out, so
 * failed sends don't count against the limit. Zero removes it.
 */
export async function settleEmails(reservation: EmailReservation, sent: number): Promise<void> {
  if (reservation.id === null || sent >= reservation.granted) return;
  const { error } =
    sent > 0
      ? await supabaseAdmin.from("email_sends").update({ emails: sent }).eq("id", reservation.id)
      : await supabaseAdmin.from("email_sends").delete().eq("id", reservation.id);
  if (error) console.error("[email-budget] Couldn't update a send:", error);
}
