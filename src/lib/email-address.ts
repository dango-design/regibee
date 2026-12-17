// Email addresses: checking one, and telling whether two are the same person's.
// Shared by the browser, the server and the phone app. No imports.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Whether a search box value is a whole email address rather than a name. */
export function looksLikeEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length <= 254 && EMAIL_PATTERN.test(trimmed);
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

// Gmail ignores dots before the @, so be.linda@gmail.com and belinda@gmail.com
// are one inbox, and googlemail.com is the same as gmail.com. People sign up
// with the dots in other places than on the address a host typed. At most
// other mail services a dot makes a different person's address, so only
// Gmail's get this.
// Gmail ignores a +tag too, but people add one to keep accounts apart, so a
// +tag still makes a different address here.
const GMAIL_PATTERN = /^([^@]*[^.@][^@]*)@(?:gmail|googlemail)\.com$/;

/** The letters of a Gmail address before its @, without the dots. Null for any other address. */
function gmailName(email: string): string | null {
  return GMAIL_PATTERN.exec(normalizeEmail(email))?.[1].replaceAll(".", "") ?? null;
}

/**
 * Whether two addresses reach the same inbox: the same without case or spaces
 * around them, or the same Gmail address with other dots. Use it to match an
 * account to a guest row or a gift, with the account's confirmed address.
 * email_match_key in the database has the same rule. Change both together.
 *
 * Don't use it for what an address may do (star_emails, support_emails).
 */
export function sameEmail(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a?.trim() || !b?.trim()) return false;
  if (normalizeEmail(a) === normalizeEmail(b)) return true;
  const name = gmailName(a);
  return name !== null && name === gmailName(b);
}

/**
 * The operator and value that find this email's rows in the database, for
 * `.filter(column, ...emailFilter(email))`. It finds what sameEmail matches.
 *
 * Say "as typed" for a column that keeps the address as the person typed it.
 * That can match a little more than the email, since PostgREST reads `*` in a
 * `like` as a wildcard and it can't be escaped. So check each row with
 * sameEmail after. Other columns hold addresses in lowercase.
 */
export function emailFilter(email: string, saved: "lowercase" | "as typed" = "lowercase"): [operator: string, value: string] {
  const name = gmailName(email);
  if (name !== null) {
    const letters = [...name].map((char) => (/[a-z0-9]/.test(char) ? char : `\\${char}`));
    return ["imatch", `^\\.*${letters.join("\\.*")}\\.*@(gmail|googlemail)\\.com$`];
  }
  if (saved === "lowercase") return ["eq", normalizeEmail(email)];
  return ["ilike", email.trim().replace(/[\\%_]/g, (char) => `\\${char}`)];
}

/**
 * Puts rows with exactly this address first. One event can hold both
 * spellings of a Gmail address, and the one the account uses should win.
 */
export function exactEmailFirst<T extends { email: string | null }>(rows: T[], email: string): T[] {
  const exact = (row: T) => row.email !== null && normalizeEmail(row.email) === normalizeEmail(email);
  return [...rows.filter(exact), ...rows.filter((row) => !exact(row))];
}
