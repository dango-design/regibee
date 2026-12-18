// The people on an event's "Hosted by" line. The website's form, its server
// actions, the invitation and the phone app all follow these rules. No
// imports, so the phone app can share it through @shared/*.
//
// The line is a list in events.hosts_shown, in the order it reads. Each
// person on it is one of:
// - an account that hosts the event on Regibee: its owner or a co-host of
//   either role (user_id). Their name can link to their profile (link).
// - anyone else with a profile (profile): someone a host of the event
//   follows, who approved that. Their name links to their profile, and they
//   get no part in managing the event.
// - anyone else, by name only: someone with no account, or not linked.
//
// The name is whatever the host typed, so it can differ from the profile's.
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
  /**
   * The id in a profile's link (profiles.public_id), for someone who doesn't
   * host the event. Their name always links. Never with user_id.
   */
  profile?: string;
}

/** Someone a name can link to who doesn't host the event. */
export interface LinkablePerson {
  /** profiles.public_id. */
  publicId: string;
  /** Their profile name. */
  name: string;
  /** Their profile's path (/u/…), for the invitation's preview. */
  path: string;
  photoUrl: string | null;
}

/** A host of the event, as the functions here need them. */
interface LineHost {
  userId: string;
  name: string;
  /** Missing from older servers. */
  publicId?: string;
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
/** As in src/lib/profile-link.ts. */
const PUBLIC_ID = /^[a-kmnp-z2-9]{10}$/;

function cleanName(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_HOST_NAME).trim() : "";
}

/**
 * The list from the database or a form, cleaned: names trimmed, empty ones
 * dropped, each account and profile once, at most MAX_SHOWN_HOSTS. Null for anything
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
      const profile = typeof value.profile === "string" && PUBLIC_ID.test(value.profile) ? value.profile : null;
      hosts.push(profile && !seen.has(profile) ? { name, profile } : { name });
      if (profile) seen.add(profile);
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
 * The list with only accounts that host the event kept as accounts, and only
 * the profiles in `profiles` kept linked. Someone who stopped co-hosting, or
 * whose profile can't be linked anymore, stays on the line by name.
 */
export function keepOnlyHosts(
  hosts: ShownHost[],
  hostIds: ReadonlySet<string>,
  profiles: ReadonlySet<string> = new Set(),
): ShownHost[] {
  return hosts.map((h) => {
    const kept = h.user_id ? hostIds.has(h.user_id) : !h.profile || profiles.has(h.profile);
    return kept ? h : { name: h.name };
  });
}

/** The profiles the list links to that aren't there as hosts. */
export function linkedProfiles(hosts: ShownHost[] | null): string[] {
  return (hosts ?? []).flatMap((h) => h.profile ?? []);
}

/**
 * Where the form starts: the saved list, or for an event from before it, the
 * saved text as one name. Empty when neither has anyone. Someone linked by
 * profile who has become a host since is on it as a host.
 */
export function startingShownHosts(
  event: { hosted_by?: string | null; hosts_shown?: unknown } | null | undefined,
  hosts: LineHost[],
  people: LinkablePerson[] = [],
): ShownHost[] {
  const saved = readShownHosts(event?.hosts_shown);
  if (saved) {
    const asHosts = saved.map((h): ShownHost => {
      const host = h.profile ? hosts.find((other) => other.publicId === h.profile) : undefined;
      if (!host) return h;
      return saved.some((other) => other.user_id === host.userId)
        ? { name: h.name }
        : { user_id: host.userId, name: h.name, link: true };
    });
    return keepOnlyHosts(asHosts, new Set(hosts.map((h) => h.userId)), new Set(people.map((p) => p.publicId)));
  }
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

// ── Linking a name to a profile, in the form ─────────────────

/** Someone a name on the line can link to, in the form's list. */
export interface LinkChoice {
  /** A host's user id, or anyone else's public id. */
  key: string;
  name: string;
  photoUrl: string | null;
  isHost: boolean;
}

/** Who this entry links to, as a LinkChoice's key, or null. */
export function linkKey(entry: ShownHost): string | null {
  if (entry.user_id) return entry.link === false ? null : entry.user_id;
  return entry.profile ?? null;
}

/** Who the name at `index` can link to: the event's hosts first, then everyone else, leaving out anyone another name links to. */
export function linkChoices<H extends LineHost>(
  list: ShownHost[],
  index: number,
  hosts: H[],
  people: LinkablePerson[],
): LinkChoice[] {
  const taken = new Set(list.flatMap((entry, i) => (i === index ? [] : (linkKey(entry) ?? []))));
  const hostProfiles = new Set(hosts.map((h) => h.publicId));
  return [
    ...hosts.map((h) => ({ key: h.userId, name: h.name, photoUrl: null, isHost: true })),
    ...people
      .filter((p) => !hostProfiles.has(p.publicId))
      .map((p) => ({ key: p.publicId, name: p.name, photoUrl: p.photoUrl, isHost: false })),
  ].filter((choice) => !taken.has(choice.key));
}

/**
 * The list with the name at `index` linked to `choice`, or to nobody. A name
 * that was typed stays. An empty one takes the profile's name.
 */
export function withLink(list: ShownHost[], index: number, choice: LinkChoice | null): ShownHost[] {
  return list.map((entry, i): ShownHost => {
    if (i !== index) {
      // The account was on another name with its link off. Each account is on the line once.
      return choice?.isHost && entry.user_id === choice.key ? { name: entry.name } : entry;
    }
    // A host stays on the line as a host, so the form doesn't offer to add them again.
    if (!choice) return entry.user_id ? { ...entry, link: false } : { name: entry.name };
    const name = entry.name.trim() ? entry.name : choice.name;
    return choice.isHost ? { user_id: choice.key, name, link: true } : { name, profile: choice.key };
  });
}

/** Where each person's profile is, for hostedByPeople. */
export function linkPaths(hosts: { userId: string; path: string }[], people: LinkablePerson[]): Map<string, string> {
  return new Map([
    ...hosts.filter((h) => h.path).map((h) => [h.userId, h.path] as const),
    ...people.map((p) => [p.publicId, p.path] as const),
  ]);
}

/**
 * The line for the invitation, with a link for each account that asked for
 * one and has a profile path in `paths`, by user id or public id. The server
 * puts only the paths that may be linked there. Null when nobody links, and the invitation shows hosted_by as text.
 */
export function hostedByPeople(hosts: ShownHost[] | null, paths: ReadonlyMap<string, string>): HostedByPerson[] | null {
  if (!hosts?.length) return null;
  const people = hosts.map((h) => ({
    name: h.name,
    href: paths.get(linkKey(h) ?? "") ?? null,
  }));
  return people.some((p) => p.href) ? people : null;
}
