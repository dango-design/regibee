// Reporting a profile, a comment on an invitation, an invitation or a list
// (see "Reports" in .claude/rules/reports.md). The words and rules here are
// the website's and the phone app's, so this file has no imports.

export type ReportKind = "profile" | "comment" | "photo" | "event" | "list";

export type ReportReason = "sexual" | "harassment" | "scam" | "other";

/** The reasons, in the order the form lists them. */
export const REPORT_REASONS: readonly { id: ReportReason; label: string }[] = [
  { id: "sexual", label: "Sexual or vulgar" },
  { id: "harassment", label: "Harassment or hate" },
  { id: "scam", label: "Scam" },
  { id: "other", label: "Something else" },
];

export const MAX_REPORT_NOTE_LENGTH = 1000;

/** Reports an account can send in a day. */
export const DAILY_REPORTS_PER_ACCOUNT = 10;
/** Reports one internet address can send in a day while signed out. */
export const DAILY_REPORTS_PER_ADDRESS = 5;
/** Reports everyone signed out can send in a day, together. */
export const DAILY_SIGNED_OUT_REPORTS = 200;

/** Where reports go, and where to write when the form can't send one. */
export const REPORTS_EMAIL = "contact@regibee.com";

export const TOO_MANY_REPORTS = `You've sent a lot of reports today. Email ${REPORTS_EMAIL} instead.`;

/** What a report is about, as the website and the app send it. */
export type ReportTarget =
  | { kind: "profile"; profile: string }
  | { kind: "comment"; slug: string; token?: string | null; commentId: string }
  | { kind: "photo"; slug: string; token?: string | null; photoId: string }
  | { kind: "event"; slug: string }
  | { kind: "list"; slug: string };

export function isReportReason(value: unknown): value is ReportReason {
  return REPORT_REASONS.some((reason) => reason.id === value);
}

export function reasonLabel(reason: ReportReason): string {
  return REPORT_REASONS.find((r) => r.id === reason)?.label ?? "Something else";
}

/** The first word of a name, for "Dana won't be told." */
function firstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first || null;
}

/** The form's title, such as "Report Dana Whitfield". */
export function reportTitle(kind: ReportKind, name?: string | null): string {
  switch (kind) {
    case "profile":
      return name?.trim() ? `Report ${name.trim()}` : "Report profile";
    case "comment":
      return "Report comment";
    case "photo":
      return "Report photo";
    case "event":
      return "Report invitation";
    case "list":
      return "Report list";
  }
}

/** The line under the title: whoever is reported never learns who did it. */
export function reportPrivacyLine(kind: ReportKind, name?: string | null): string {
  if (kind === "event") return "The hosts won't be told.";
  if (kind === "list") return "The list's owners won't be told.";
  const first = firstName(name);
  return first ? `${first} won't be told.` : "They won't be told.";
}

export const REPORT_SENT_TITLE = "Report sent";
export const REPORT_SENT_BODY = "Thanks. Our team will look at it.";

/** "Block Dana", offered after reporting a profile while signed in. */
export function blockLabel(name?: string | null): string {
  const first = firstName(name);
  return first ? `Block ${first}` : "Block";
}

/** The note as it's saved: trimmed, and null when empty. */
export function cleanReportNote(note: unknown): { note: string | null } | { error: string } {
  if (note === null || note === undefined) return { note: null };
  if (typeof note !== "string") return { error: "Check the note and try again." };
  const trimmed = note.trim();
  if (!trimmed) return { note: null };
  if (trimmed.length > MAX_REPORT_NOTE_LENGTH) {
    return { error: `Keep the note under ${MAX_REPORT_NOTE_LENGTH} characters.` };
  }
  return { note: trimmed };
}

/** The email's subject, such as "New report: a comment, harassment or hate". */
export function reportSubject(kind: ReportKind, reason: ReportReason): string {
  const what = { profile: "a profile", comment: "a comment", photo: "a photo", event: "an invitation", list: "a list" }[kind];
  return `New report: ${what}, ${reasonLabel(reason).toLowerCase()}`;
}
