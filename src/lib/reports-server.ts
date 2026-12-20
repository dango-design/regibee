import crypto from "crypto";
import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { ReportKind, ReportReason } from "@/lib/reports";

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
}

/** The support page that shows what was reported. */
function supportHref(row: {
  kind: ReportKind;
  reported_user_id: string | null;
  registry_id: string | null;
  event_id: string | null;
}): string | null {
  if (row.kind === "list") return row.registry_id ? `/support/lists/${row.registry_id}` : null;
  if (row.kind === "event" || row.kind === "comment") return row.event_id ? `/support/events/${row.event_id}` : null;
  return row.reported_user_id ? `/support/users/${row.reported_user_id}` : null;
}

/** The newest reports, for /support/reports. Call it only after requireSupport. */
export async function loadReportsForSupport(limit = 200): Promise<SupportReport[]> {
  const { data, error } = await supabaseAdmin
    .from("content_reports")
    .select("id, created_at, kind, reason, note, copy, reporter_id, reported_user_id, registry_id, event_id")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Couldn't load reports: ${error.message}`);
  const rows = data ?? [];

  const reporterIds = [...new Set(rows.map((row) => row.reporter_id as string | null).filter(Boolean))] as string[];
  const names = new Map<string, string | null>();
  if (reporterIds.length > 0) {
    const { data: profiles } = await supabaseAdmin.from("profiles").select("id, full_name").in("id", reporterIds);
    for (const profile of profiles ?? []) names.set(profile.id as string, (profile.full_name as string | null) ?? null);
  }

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
    reporter: row.reporter_id
      ? { id: row.reporter_id as string, name: names.get(row.reporter_id as string) ?? null }
      : null,
  }));
}
