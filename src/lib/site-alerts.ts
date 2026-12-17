// Who gets the emails that warn about the site itself: auth-email-alert.ts,
// basic-email-alert.ts and main-tests.ts.

/**
 * The addresses in ALERT_EMAIL: one, or several with commas between them.
 * Empty when it's unset, and then no warning is sent.
 */
export function alertRecipients(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((address) => address.trim())
    .filter(Boolean);
}
