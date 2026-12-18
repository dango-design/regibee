// Where a new account came from, as one word from a fixed list, so we can tell
// whether guests, hosts or our own pages bring people in. It goes to PostHog
// with account_confirmed and signup_opened (see "Analytics" in
// .claude/rules/analytics.md), so it never holds a link, a name or an id.
//
// Links to sign-up and log-in can name it with ?from=, as the offer of an
// account does. Every other link already says which page to come back to with
// ?redirect=, and the kind of page is the source.
//
// No imports, so the phone app can share it.

export const SIGNUP_SOURCES = [
  // The offer of an account after an RSVP or a gift (src/lib/account-prompt.ts):
  // the card on the page, then the link in the confirmation email.
  "offer_rsvp",
  "offer_quiet",
  "offer_gift",
  "email_rsvp",
  "email_gift",
  // Any other sign-up or log-in link on a page someone was sent.
  "invitation",
  "list",
  "profile",
  "host_invite",
  "manager_invite",
  "follow_invite",
  "list_request",
  "address_request",
  "group_gift",
  // Regibee's own pages, the app's first screen, or the sign-up page opened by itself.
  "direct",
] as const;

export type SignupSource = (typeof SIGNUP_SOURCES)[number];

/** The first part of a page's path → what it is. */
const PAGE_SOURCES: Record<string, SignupSource> = {
  e: "invitation",
  r: "list",
  u: "profile",
  "host-invite": "host_invite",
  invite: "manager_invite",
  "follow-invite": "follow_invite",
  "list-request": "list_request",
  "address-request": "address_request",
  "group-gift": "group_gift",
};

/** The word, when it's on the list. It can come from a link or a browser, so anything else is null. */
export function readSignupSource(value: unknown): SignupSource | null {
  return SIGNUP_SOURCES.find((source) => source === value) ?? null;
}

/** The source a link names, or the kind of page it comes back to. */
export function signupSource(from: string | null | undefined, redirect: string | null | undefined): SignupSource {
  const named = readSignupSource(from);
  if (named) return named;
  const first = /^\/([^/?#]+)/.exec(redirect ?? "")?.[1] ?? "";
  return Object.hasOwn(PAGE_SOURCES, first) ? PAGE_SOURCES[first] : "direct";
}

/** The sign-up or log-in page, with the page to come back to and the source, when there's one to pass on. */
export function accountPageHref(page: "/signup" | "/login", redirect: string | null, source: SignupSource): string {
  const params = new URLSearchParams();
  if (redirect) params.set("redirect", redirect);
  if (source !== signupSource(null, redirect)) params.set("from", source);
  const query = params.toString();
  return query ? `${page}?${query}` : page;
}

/** The phone app sends the source in this header, since its Google and Apple sign-ins can't carry it. */
export const SIGNUP_SOURCE_HEADER = "X-Signup-Source";
