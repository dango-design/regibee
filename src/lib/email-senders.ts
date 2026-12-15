// Who Regibee's emails come from.
//
// Email a host sends to guests comes from its own subdomain. It goes to
// addresses a host typed in, so it is the most likely to bounce or be marked
// as spam. Inbox providers score each sending domain, so keeping it apart
// helps protect the emails people need to use their account, such as password
// resets, which come from regibee.com.
//
// Both domains must be verified in Resend. Resend refuses an email from a
// domain that isn't.

import { cleanFromName } from "./event-sends.ts";

/** Emails from Regibee itself. Supabase's account emails use this address too. */
export const FROM = "Regibee <notifications@regibee.com>";

/** The address on emails sent in a host's name. */
export const HOST_EMAIL_ADDRESS = "notifications@invites.regibee.com";

/**
 * The From line for an email sent in a host's name, so guests know who it's
 * from. Quotes and angle brackets in the name would break the address, so
 * they go.
 */
export function fromHost(hostName: string): string {
  const name = cleanFromName(hostName);
  return name ? `"${name} via Regibee" <${HOST_EMAIL_ADDRESS}>` : `Regibee <${HOST_EMAIL_ADDRESS}>`;
}

/**
 * Where replies to a host's email go. With no host to reply to, they go to
 * Regibee's own address, which no host reads. Without this they'd go to the
 * From address and bounce, since the subdomain only sends mail.
 */
export function hostReplyTo(replyTo: string | string[] | null): string | string[] {
  return replyTo && replyTo.length > 0 ? replyTo : "notifications@regibee.com";
}
