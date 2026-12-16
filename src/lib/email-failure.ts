// What a host sees when Resend refuses emails they sent. Regibee's own limits
// (account-levels.ts) have their own messages.
//
// No imports, so unit tests can load this file on its own.

/** Resend's daily limit covers a calendar day in UTC, so it resets at the next midnight UTC. */
export function dailyLimitResetsAt(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/** Resend's name for an error, such as "daily_quota_exceeded". */
function errorName(error: unknown): unknown {
  return error && typeof error === "object" && "name" in error ? error.name : null;
}

const LIMIT_ERRORS: unknown[] = ["daily_quota_exceeded", "monthly_quota_exceeded", "rate_limit_exceeded"];

/**
 * Whether Resend refused the emails because of a limit. They certainly didn't
 * go out, so sending them again later can't email anyone twice. After any
 * other failure, such as a lost connection, Resend may have taken them.
 */
export function refusedForLimit(error: unknown): boolean {
  return LIMIT_ERRORS.includes(errorName(error));
}

/** "Dec 14, 4:00 PM PST", or the time in UTC when the zone is missing or unknown. */
function timeIn(at: Date, timeZone: string | null): string {
  const format = (zone: string) =>
    at.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: zone,
      timeZoneName: "short",
    });
  try {
    return format(timeZone || "UTC");
  } catch {
    return format("UTC");
  }
}

/**
 * The message for emails Resend didn't take. `what` says what failed, and
 * `error` is Resend's error, whose name says which limit was reached. The
 * reset time is written out in full, because the Messages tab keeps showing
 * the message on later days, when "tomorrow" would be wrong.
 */
export function sendFailedMessage(
  error: unknown,
  timeZone: string | null,
  { what = "Some emails didn't send.", now = new Date() }: { what?: string; now?: Date } = {},
): string {
  const name = errorName(error);
  if (name === "daily_quota_exceeded") {
    return `${what} Regibee reached its email limit for the day. Try again after ${timeIn(dailyLimitResetsAt(now), timeZone)}.`;
  }
  // Resend doesn't say when the free plan's month starts over, so this gives no date.
  if (name === "monthly_quota_exceeded") {
    return `${what} Regibee reached its email limit for the month.`;
  }
  return `${what} Try again in a few minutes.`;
}
