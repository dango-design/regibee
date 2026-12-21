// Words and rules for suspended accounts and handled reports, shared by the
// website and the phone app (see "Support actions" in
// .claude/rules/support-view.md). Only relative imports: the app imports this
// file through @shared/*.

import { REPORTS_EMAIL } from "./reports.ts";

/** What someone sees when a suspended account tries to sign in. */
export const SUSPENDED_SIGN_IN = `This account is suspended. Email ${REPORTS_EMAIL} if you think we got it wrong.`;

/** Supabase Auth's error code for a banned account, which is how a suspension stops sign-in. */
export const BANNED_CODE = "user_banned";

/**
 * Whether a Supabase Auth error says the account is banned. Supabase sends
 * the code `user_banned`, and the words "User is banned" or "User Banned".
 */
export function isSuspendedError(error: { code?: unknown; message?: unknown } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === BANNED_CODE) return true;
  return typeof error.message === "string" && /user[ _]?(is )?banned/i.test(error.message);
}

/**
 * The words for an email and password sign-in that failed, on the website
 * and in the app. Supabase's own message for anything else.
 */
export function signInErrorMessage(error: { code?: unknown; message?: unknown }): string {
  if (isSuspendedError(error)) return SUSPENDED_SIGN_IN;
  const message = typeof error.message === "string" ? error.message : "";
  if (/invalid login/i.test(message)) return "That email and password don't match.";
  return message || "Something went wrong. Try again.";
}

/** Longest reason for a suspension, and longest note on a handled report. */
export const SUPPORT_NOTE_MAX = 500;

/** Which reports /support/reports shows. Open is the default. */
export type ReportFilter = "open" | "handled" | "all";

export const REPORT_FILTERS: { value: ReportFilter; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "handled", label: "Handled" },
  { value: "all", label: "All" },
];

/** The filter from the page's `?show=`. Anything else is Open. */
export function parseReportFilter(value: string | string[] | null | undefined): ReportFilter {
  const one = Array.isArray(value) ? value[0] : value;
  return one === "handled" || one === "all" ? one : "open";
}

/**
 * A reason or note as it's saved: trimmed, and null when empty. Returns an
 * error instead when it's too long, or when it's required and empty.
 */
export function cleanSupportNote(
  value: unknown,
  required: boolean,
): { ok: true; note: string | null } | { ok: false; error: string } {
  const note = typeof value === "string" ? value.trim() : "";
  if (!note) return required ? { ok: false, error: "Write a reason." } : { ok: true, note: null };
  if (note.length > SUPPORT_NOTE_MAX) return { ok: false, error: `Keep it under ${SUPPORT_NOTE_MAX} characters.` };
  return { ok: true, note };
}
