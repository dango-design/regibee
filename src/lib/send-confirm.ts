// What a host sees before an email to guests goes out: who gets it and what
// it says, with one last button. The composer's invitations, save the dates
// and reminders ask, and so do messages and emails about a new date, time or
// place. After it, an email to go now still waits UNDO_SECONDS
// (src/lib/event-sends.ts) so the host can undo it. The website's dialog is
// SendConfirmDialog (src/components/send-confirm-dialog.tsx); the app asks
// with an alert (mobile/src/lib/send-confirm.ts). Only relative imports of
// shared files, so the phone app can share it.

import { recipientsLine } from "./recipients.ts";

/** How many names the confirm lists before "and 12 others". */
export const CONFIRM_NAMES_SHOWN = 8;

export interface SendConfirm {
  title: string;
  /** "To", "Subject" and, for a scheduled send, "Sends". */
  rows: { label: string; value: string }[];
  confirmLabel: string;
}

const guestsWord = (n: number) => (n === 1 ? "1 guest" : `${n} guests`);

/** "Maria Garcia, Luis Garcia and 4 others". */
export function confirmNames(names: string[], total: number): string {
  return recipientsLine(names, total, CONFIRM_NAMES_SHOWN);
}

function rows(names: string[], count: number, subject: string, when?: string | null) {
  const list = [
    ...(count > 0 ? [{ label: "To", value: confirmNames(names, count) }] : []),
    { label: "Subject", value: subject.trim() || "No subject" },
  ];
  if (when) list.push({ label: "Sends", value: when });
  return list;
}

/**
 * The composer's invitation, save the date or reminder. `names` are the
 * guests it reaches, `kind` the email's name ("Invitation"), and `when` the
 * time a scheduled one goes, as the page writes it.
 */
export function composerConfirm(opts: {
  kind: string;
  names: string[];
  subject: string;
  when?: string | null;
  /** For a scheduled send to a group: "Everyone going". Who's in it can change before it goes. */
  group?: string | null;
}): SendConfirm {
  const kind = opts.kind.toLowerCase();
  const count = opts.names.length;
  if (opts.when && opts.group) {
    return {
      title: `Schedule this ${kind}?`,
      rows: [{ label: "To", value: `${opts.group}, ${count} now` }, ...rows([], 0, opts.subject, opts.when)],
      confirmLabel: "Schedule",
    };
  }
  return {
    title: opts.when ? `Schedule this ${kind} for ${guestsWord(count)}?` : `Send this ${kind} to ${guestsWord(count)}?`,
    rows: rows(opts.names, count, opts.subject, opts.when),
    confirmLabel: opts.when ? "Schedule" : "Send now",
  };
}

/**
 * A message to guests. `names` are who each email greets, one per email
 * (checkEventMessage), so a child shows with the parent it reaches through.
 * With nobody to email, it's only posted: on the invitation for `everyone`,
 * or on the guests' own invitations.
 */
export function messageConfirm(opts: {
  names: string[];
  emails: number;
  subject: string;
  /** The guest's name, for a message to one guest. */
  guest?: string | null;
  everyone: boolean;
}): SendConfirm {
  if (opts.emails === 0) {
    return {
      title: opts.everyone ? "Post this on the invitation?" : "Post this on their invitations?",
      rows: rows([], 0, opts.subject),
      confirmLabel: "Post now",
    };
  }
  return {
    title: `Send this message to ${opts.guest ?? guestsWord(opts.emails)}?`,
    rows: rows(opts.names, opts.emails, opts.subject),
    confirmLabel: "Send now",
  };
}

/** An email about a new date, time or place. With nobody to email, it's only posted. */
export function changeConfirm(opts: { names: string[]; emails: number; subject: string }): SendConfirm {
  if (opts.emails === 0) {
    return { title: "Post this on the invitation?", rows: rows([], 0, opts.subject), confirmLabel: "Post now" };
  }
  return {
    title: `Send this email to ${guestsWord(opts.emails)}?`,
    rows: rows(opts.names, opts.emails, opts.subject),
    confirmLabel: "Send now",
  };
}

/** The toast while an email waits: "Sending to 4 guests…" or "Posting…". */
export function sendingLine(emails: number, guest?: string | null): string {
  if (emails === 0) return "Posting…";
  return `Sending to ${guest ?? guestsWord(emails)}…`;
}
