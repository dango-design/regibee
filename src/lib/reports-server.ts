import crypto from "crypto";
import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { ReportKind, ReportReason } from "@/lib/reports";
import type { ReportFilter } from "@/lib/suspensions";

// Server only. Reading and tidying the reports people send (see "Reports" in
// .claude/rules/reports.md). sendReport in src/lib/actions/reports.ts saves
// them.

const DAY_MS = 24 * 60 * 60 * 1000;
/** Reports are deleted a year after they're sent. The privacy policy says so. */
const KEEP_MS = 365 * DAY_MS;

/**
 * The internet address a request came from, as Vercel passes it. Null when
 * there's none, such as in a test without a proxy.
 */
export async function requestAddress(): Promise<string | null> {
  const list = await headers();
  const forwarded = list.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || list.get("x-real-ip")?.trim() || null;
}

/**
 * What's kept of a signed-out reporter's internet address, to count their
 * reports: a keyed hash, so the table never holds the address and can't be
 * matched to one without the server's key. Cleared after a day.
 */
export function reportAddressHash(address: string): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to count reports");
  return crypto.createHmac("sha256", key).update(`report-address:${address.trim().toLowerCase()}`).digest("base64url");
}

/** Forgets signed-out reporters' addresses after a day, and deletes reports after a year. Run daily. */
export async function clearOldReports(now = new Date()): Promise<void> {
  const [hashes, old] = await Promise.all([
    supabaseAdmin
      .from("content_reports")
      .update({ address_hash: null })
      .not("address_hash", "is", null)
      .lt("created_at", new Date(now.getTime() - DAY_MS).toISOString()),
    supabaseAdmin
      .from("content_reports")
      .delete()
      .lt("created_at", new Date(now.getTime() - KEEP_MS).toISOString()),
  ]);
  if (hashes.error) console.error("[reports] Couldn't clear old address hashes:", hashes.error);
  if (old.error) console.error("[reports] Couldn't delete old reports:", old.error);
}

/** What the reporter saw, kept with the report. */
export interface ReportCopy {
  /** The person's name: the profile's, the comment's writer, or the list's or event's owner. */
  name?: string | null;
  /** The list's or event's title. */
  title?: string | null;
  /** The comment's words. */
  text?: string | null;
}

/** One report, as the support team's page shows it. */
export interface SupportReport {
  id: string;
  createdAt: string;
  kind: ReportKind;
  reason: ReportReason;
  note: string | null;
  copy: ReportCopy;
  /** The support page for what was reported, or null when there's none. */
  href: string | null;
  reporter: { id: string; name: string | null } | null;
  /** The account behind what was reported, for a link to its support page. */
  reportedUserId: string | null;
  /** Who on the support team marked it handled, when, and their note. Null while it's open. */
  handled: { at: string; by: { id: string; name: string | null } | null; note: string | null } | null;
}

/** The support page that shows what was reported. */
function supportHref(row: {
  kind: ReportKind;
  reported_user_id: string | null;
  registry_id: string | null;
  event_id: string | null;
}): string | null {
  if (row.kind === "list") return row.registry_id ? `/support/lists/${row.registry_id}` : null;
  if (row.kind === "event" || row.kind === "comment" || row.kind === "photo") return row.event_id ? `/support/events/${row.event_id}` : null;
  return row.reported_user_id ? `/support/users/${row.reported_user_id}` : null;
}

const REPORT_COLUMNS =
  "id, created_at, kind, reason, note, copy, reporter_id, reported_user_id, registry_id, event_id, handled_at, handled_by, handled_note";

/**
 * The newest reports, for /support/reports: the open ones, the handled ones,
 * or all. Call it only after requireSupport.
 */
export async function loadReportsForSupport(filter: ReportFilter = "open", limit = 200): Promise<SupportReport[]> {
  let query = supabaseAdmin.from("content_reports").select(REPORT_COLUMNS);
  if (filter === "open") query = query.is("handled_at", null);
  if (filter === "handled") query = query.not("handled_at", "is", null);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(limit);
  if (error) throw new Error(`Couldn't load reports: ${error.message}`);
  return toSupportReports((data ?? []) as ReportRow[]);
}

/** The reports about one account, newest first, for its support page. Call it only after requireSupport. */
export async function loadReportsAboutAccount(userId: string, limit = 50): Promise<SupportReport[]> {
  const { data, error } = await supabaseAdmin
    .from("content_reports")
    .select(REPORT_COLUMNS)
    .eq("reported_user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Couldn't load reports: ${error.message}`);
  return toSupportReports((data ?? []) as ReportRow[]);
}

/** How many reports nobody has handled yet, for the link on the search page. Null if it can't tell. */
export async function countOpenReports(): Promise<number | null> {
  const { count, error } = await supabaseAdmin
    .from("content_reports")
    .select("id", { count: "exact", head: true })
    .is("handled_at", null);
  return error ? null : (count ?? 0);
}

interface ReportRow {
  id: string;
  created_at: string;
  kind: string;
  reason: string;
  note: string | null;
  copy: unknown;
  reporter_id: string | null;
  reported_user_id: string | null;
  registry_id: string | null;
  event_id: string | null;
  handled_at: string | null;
  handled_by: string | null;
  handled_note: string | null;
}

async function toSupportReports(rows: ReportRow[]): Promise<SupportReport[]> {
  const accountIds = [
    ...new Set(
      rows.flatMap((row) => [row.reporter_id as string | null, row.handled_by as string | null]).filter(Boolean),
    ),
  ] as string[];
  const names = new Map<string, string | null>();
  if (accountIds.length > 0) {
    const { data: profiles } = await supabaseAdmin.from("profiles").select("id, full_name").in("id", accountIds);
    for (const profile of profiles ?? []) names.set(profile.id as string, (profile.full_name as string | null) ?? null);
  }
  const person = (id: string | null) => (id ? { id, name: names.get(id) ?? null } : null);

  return rows.map((row) => ({
    id: row.id as string,
    createdAt: row.created_at as string,
    kind: row.kind as ReportKind,
    reason: row.reason as ReportReason,
    note: (row.note as string | null) ?? null,
    copy: (row.copy as ReportCopy | null) ?? {},
    href: supportHref({
      kind: row.kind as ReportKind,
      reported_user_id: row.reported_user_id as string | null,
      registry_id: row.registry_id as string | null,
      event_id: row.event_id as string | null,
    }),
    reporter: person((row.reporter_id as string | null) ?? null),
    reportedUserId: (row.reported_user_id as string | null) ?? null,
    handled: row.handled_at
      ? {
          at: row.handled_at as string,
          by: person((row.handled_by as string | null) ?? null),
          note: (row.handled_note as string | null) ?? null,
        }
      : null,
  }));
}
