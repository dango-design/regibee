// The people on an event's "Hosted by" line. The website's form, its server
// actions, the invitation and the phone app all follow these rules. No
// imports, so the phone app can share it through @shared/*.
//
// The line is a list in events.hosts_shown, in the order it reads. Each
// person on it is one of:
// - an account that hosts the event on Regibee: its owner or a co-host of
//   either role (user_id). Their name can link to their profile (link).
// - anyone else, by name only: someone helping host in person who doesn't
//   need to manage the event, or has no account.
//
// Who manages the event and who the line names are separate: a co-host can
// be left off it, and a name on it needs no account.
//
// events.hosted_by still holds the line as text, made from this list on
// every save (hostedByText). Emails, the card picture, the Events tab and
// older app builds read only that. A null hosts_shown means an event saved
// before the list existed, or by an older app build: the line is hosted_by
// alone, with no links.

/** One person on the "Hosted by" line, as events.hosts_shown stores them. */
export interface ShownHost {
  /** An account that hosts the event: its owner or a co-host. Missing for a name typed in. */
  user_id?: string;
  /** The name the line shows. For an account, it starts as their profile name and the host can shorten it. */
  name: string;
  /** Link the name to the account's profile. Only with user_id. */
  link?: boolean;
}

/** One person on the line as the invitation shows it. The server works out each link. */
export interface HostedByPerson {
  name: string;
  /** Their profile's path (/u/…), or null for no link. */
  href: string | null;
}

export const MAX_SHOWN_HOSTS = 8;
/** events.hosted_by holds at most this many characters (015_events.sql). */
export const MAX_HOSTED_BY = 120;
/** One name can take the whole line, so an event's text from before the list fits as one name. */
export const MAX_HOST_NAME = MAX_HOSTED_BY;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanName(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_HOST_NAME).trim() : "";
}

/**
 * The list from the database or a form, cleaned: names trimmed, empty ones
 * dropped, each account once, at most MAX_SHOWN_HOSTS. Null for anything
 * that isn't a list, which means no list was saved or sent.
 */
export function readShownHosts(raw: unknown): ShownHost[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const hosts: ShownHost[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const value = entry as Record<string, unknown>;
    const name = cleanName(value.name);
    if (!name) continue;
    const userId = typeof value.user_id === "string" && UUID.test(value.user_id) ? value.user_id.toLowerCase() : null;
    if (userId) {
      if (seen.has(userId)) continue;
      seen.add(userId);
      hosts.push({ user_id: userId, name, link: value.link !== false });
    } else {
      hosts.push({ name });
    }
    if (hosts.length === MAX_SHOWN_HOSTS) break;
  }
  return hosts;
}

/** The items with ", " between them and " & " before the last: "A", "A & B", "A, B & C". */
export function joinedParts<T>(items: T[]): (T | string)[] {
  const parts: (T | string)[] = [];
  items.forEach((item, i) => {
    if (i > 0) parts.push(i === items.length - 1 ? " & " : ", ");
    parts.push(item);
  });
  return parts;
}

/** The line as text, without "Hosted by": what events.hosted_by saves. Empty for nobody. */
export function hostedByText(hosts: { name: string }[]): string {
  return joinedParts(hosts.map((h) => h.name)).join("");
}

/** What's wrong with the list, for the form and the server, or null. */
export function shownHostsProblem(hosts: { name: string }[]): string | null {
  if (hostedByText(hosts).length > MAX_HOSTED_BY) return "Hosted by is too long. Shorten some names or take someone off.";
  return null;
}

/**
 * The list with only accounts that host the event kept as accounts. Someone
 * who stopped co-hosting stays on the line by name, with no link.
 */
export function keepOnlyHosts(hosts: ShownHost[], hostIds: ReadonlySet<string>): ShownHost[] {
  return hosts.map((h) => (h.user_id && !hostIds.has(h.user_id) ? { name: h.name } : h));
}

/**
 * Where the form starts: the saved list, or for an event from before it, the
 * saved text as one name. Empty when neither has anyone.
 */
export function startingShownHosts(
  event: { hosted_by?: string | null; hosts_shown?: unknown } | null | undefined,
  hostIds: ReadonlySet<string>,
): ShownHost[] {
  const saved = readShownHosts(event?.hosts_shown);
  if (saved) return keepOnlyHosts(saved, hostIds);
  const text = cleanName(event?.hosted_by);
  return text ? [{ name: text }] : [];
}

/**
 * The columns a save writes. `sent` is the list from the form, or null when
 * the form sent none, as an older app build doesn't. Then `text` is its
 * "Hosted by" field: the saved list stays while the text still matches it,
 * and goes once the text was changed, so the line shows what was typed.
 */
export function shownHostsColumns(
  sent: ShownHost[] | null,
  text: string | null,
  saved: unknown,
): { hosted_by: string | null; hosts_shown?: ShownHost[] | null } {
  if (sent) return { hosted_by: hostedByText(sent) || null, hosts_shown: sent.length > 0 ? sent : null };
  const list = readShownHosts(saved);
  const hostedBy = text?.trim() || null;
  if (list && hostedByText(list) === (hostedBy ?? "")) return { hosted_by: hostedBy };
  return { hosted_by: hostedBy, hosts_shown: null };
}

/**
 * The line for the invitation, with a link for each account that asked for
 * one and has a profile path in `paths`. The server puts only hosts' paths
 * there. Null when nobody links, and the invitation shows hosted_by as text.
 */
export function hostedByPeople(hosts: ShownHost[] | null, paths: ReadonlyMap<string, string>): HostedByPerson[] | null {
  if (!hosts?.length) return null;
  const people = hosts.map((h) => ({
    name: h.name,
    href: h.user_id && h.link !== false ? (paths.get(h.user_id) ?? null) : null,
  }));
  return people.some((p) => p.href) ? people : null;
}
