// Changing the email address on an account. Supabase Auth does the change:
// supabase.auth.updateUser({ email }) emails a link to the new address, and
// the address changes when the link is opened. Only the new address confirms
// (double_confirm_changes in supabase/config.toml), and the old one gets a
// notice afterwards.
//
// The website's form (src/components/email-change-form.tsx) and the phone
// app's screen (mobile/src/app/account/email.tsx) share these words and
// rules. No imports, so the app can share it through @shared/*.

/** How long the link works: otp_expiry in supabase/config.toml, in hours. */
export const EMAIL_LINK_HOURS = 1;

/** Where the link's page on the site is. */
export const EMAIL_CHANGED_PATH = "/email-changed";

/** Where Supabase sends the browser after the link, on the site. */
export const EMAIL_CHANGE_REDIRECT = `/auth/callback?next=${encodeURIComponent(EMAIL_CHANGED_PATH)}`;

export interface AccountEmail {
  /** The address the account signs in with. */
  address: string;
  /** A new address waiting for its link to be opened, or null. */
  pending: string | null;
  /** The link sent to the waiting address no longer works. */
  ended: boolean;
}

/** The account's address and any change waiting, from Supabase's user. */
export function accountEmail(
  user: { email?: string | null; new_email?: string | null; email_change_sent_at?: string | null },
  now: number = Date.now(),
): AccountEmail {
  const pending = user.new_email?.trim() || null;
  const sentAt = user.email_change_sent_at ? Date.parse(user.email_change_sent_at) : NaN;
  return {
    address: user.email ?? "",
    pending,
    ended: Boolean(pending) && !(now - sentAt < EMAIL_LINK_HOURS * 60 * 60 * 1000),
  };
}

/** What's wrong with a new address someone typed, or null. */
export function newEmailProblem(current: string, typed: string): string | null {
  const address = typed.trim().toLowerCase();
  if (!address) return "Enter your new email address.";
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    return "That doesn't look like an email address.";
  }
  if (address === current.trim().toLowerCase()) return "That's already your email address.";
  return null;
}

/**
 * What to say when Supabase refuses a change. An address another account
 * uses is refused without saying so outright.
 */
export function emailChangeError(error: { code?: string; status?: number; message?: string }): string {
  const code = error.code ?? "";
  const message = error.message ?? "";
  if (code === "email_exists" || /already been registered/i.test(message)) {
    return "That address can't be used for this account. If you have another Regibee account with it, sign in to that one instead.";
  }
  if (code === "over_email_send_rate_limit" || error.status === 429 || /rate limit|only request this after/i.test(message)) {
    return "We can't send another link yet. Try again in a few minutes.";
  }
  if (code === "email_address_invalid" || code === "validation_failed" || /invalid/i.test(message)) {
    return "That doesn't look like an email address.";
  }
  return "That didn't work. Try again.";
}

/** The line under the address while a change waits. */
export function pendingEmailText(email: Pick<AccountEmail, "pending" | "ended">): string {
  return email.ended
    ? `The link we sent to ${email.pending} has ended.`
    : `We sent a link to ${email.pending}. Your email address changes when you open it.`;
}

export const EMAIL_CHANGE_WORDS = {
  title: "Email address",
  change: "Change email address",
  field: "New email address",
  hint: "We'll send a link there to confirm it.",
  send: "Send link",
  sendAgain: "Send again",
  cancelChange: "Cancel change",
  cancelFailed: "That didn't cancel. Try again.",
} as const;
