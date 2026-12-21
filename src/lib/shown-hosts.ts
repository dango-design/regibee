// The people on an event's "Hosted by" line. The website's form, its server
// actions, the invitation and the phone app all follow these rules. No
// imports, so the phone app can share it through @shared/*.
//
// The line is a list in events.hosts_shown, in the order it reads. Each name
// on it is whatever the host typed, such as "Dana" or "the soon-to-be
// grandparents", and stands for up to MAX_PEOPLE_PER_NAME people, or nobody:
// - an account that hosts the event on Regibee: its owner or a co-host of
//   any role (user_id). The name can link to their profile (link).
// - anyone else with a profile (profile): someone a host of the event
//   follows, who approved that. The name always links to them, and they get
//   no part in managing the event.
// - nobody: someone with no account, or not linked.
//
// The first person is in user_id or profile, where older app builds read it,
// and the rest are in `also`. An older build that saves the line keeps only
// the first.
//
// Who manages the event and who the line names are separate: a co-host can
// be left off it, and a name on it needs no account. A host whose account is
// on the line is a host to guests too: their comments say "Host"
// (accountsOnLine).
//
// events.hosted_by still holds the line as text, made from this list on
// every save (hostedByText). Emails, the card picture, the Events tab and
// older app builds read only that. A null hosts_shown means an event saved
// before the list existed, or by an older app build: the line is hosted_by
// alone, with no links.

/** One person a name stands for: an account that hosts the event, or anyone else's profile. */
export interface ShownPerson {
  user_id?: string;
  /** The id in a profile's link (profiles.public_id). */
  profile?: string;
}

/** One name on the "Hosted by" line, as events.hosts_shown stores it. */
export interface ShownHost {
  /** The first person, when it's an account that hosts the event. Missing for a name typed in. */
  user_id?: string;
  /** The name the line shows. For an account, it starts as their profile name and the host can shorten it. */
  name: string;
  /** Link the name to the accounts' profiles. False keeps them on the line, unlinked. */
  link?: boolean;
  /**
   * The first person, when it's someone who doesn't host the event: the id
   * in their profile's link (profiles.public_id). Their name always links.
   * Never with user_id.
   */
  profile?: string;
  /** Everyone else the name stands for, after the first. */
  also?: ShownPerson[];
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

/** The viewer's Follow for someone on the line, as the guest list sends it (src/lib/guest-follow-rules.ts). */
export interface LinkedFollow {
  publicId: string;
  state: "none" | "pending" | "approved";
  /** They follow the viewer, with the viewer's approval. */
  followsYou: boolean;
}

/** One of the people a name links to, on the invitation. */
export interface LinkedPerson {
  name: string;
  /** Their profile's path (/u/…). */
  href: string;
  photoUrl: string | null;
  /** Missing for a signed-out viewer, the viewer themselves, and someone either of them blocked. */
  follow?: LinkedFollow;
}

/** One name on the line as the invitation shows it. The server works out each link. */
export interface HostedByPerson {
  name: string;
  /** The profile the name opens, or null for no link. With `people`, the first one's, for older app builds. */
  href: string | null;
  /** Everyone the name links to, when it's more than one. The name then opens a list of them. */
  people?: LinkedPerson[];
}

export const MAX_SHOWN_HOSTS = 8;
/** The most people one name can link to. */
export const MAX_PEOPLE_PER_NAME = 6;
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

const personKey = (person: ShownPerson): string => person.user_id ?? person.profile ?? "";

/** Everyone a name stands for, the first one first, linked or not. */
export function peopleOf(entry: ShownHost): ShownPerson[] {
  const first: ShownPerson[] = entry.user_id ? [{ user_id: entry.user_id }] : entry.profile ? [{ profile: entry.profile }] : [];
  return [...first, ...(entry.also ?? [])];
}

/**
 * A name standing for these people, as it's stored: the first in user_id or
 * profile, the rest in `also`. Unlinked, a name keeps only its accounts:
 * someone else's profile is only there to link to.
 */
export function withPeople(name: string, people: ShownPerson[], link: boolean): ShownHost {
  const kept = (link ? people : people.filter((p) => p.user_id)).slice(0, MAX_PEOPLE_PER_NAME);
  if (kept.length === 0) return { name };
  const [first, ...rest] = kept;
  const entry: ShownHost = first.user_id ? { user_id: first.user_id, name, link } : { name, profile: first.profile };
  if (rest.length > 0) entry.also = rest.map((p) => (p.user_id ? { user_id: p.user_id } : { profile: p.profile }));
  return entry;
}

/** One person as stored or sent, or null when it's neither a host's account nor a profile. */
function readPerson(value: unknown): ShownPerson | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.user_id === "string" && UUID.test(raw.user_id)) return { user_id: raw.user_id.toLowerCase() };
  if (typeof raw.profile === "string" && PUBLIC_ID.test(raw.profile)) return { profile: raw.profile };
  return null;
}

/**
 * The list from the database or a form, cleaned: names trimmed, empty ones
 * dropped, each account and profile once, at most MAX_SHOWN_HOSTS names and
 * MAX_PEOPLE_PER_NAME people a name. A name whose first account is on the
 * line already is dropped: that account is on it under the other name. Null
 * for anything that isn't a list, which means no list was saved or sent.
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
    const first = readPerson(value);
    if (first?.user_id && seen.has(first.user_id)) continue;
    const link = first?.user_id ? value.link !== false : true;
    const others = Array.isArray(value.also) ? value.also.map(readPerson) : [];
    const people: ShownPerson[] = [];
    for (const person of [first, ...others]) {
      if (!person || seen.has(personKey(person))) continue;
      seen.add(personKey(person));
      people.push(person);
    }
    hosts.push(withPeople(name, people, link));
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
 * The accounts on the line, linked or not. Guests see them as the event's
 * hosts, so their comments say "Host". Null when the event has no list, as
 * before it existed: then every host who comments is shown as one.
 */
export function accountsOnLine(raw: unknown): Set<string> | null {
  const hosts = readShownHosts(raw);
  if (!hosts) return null;
  return new Set(hosts.flatMap((h) => peopleOf(h).flatMap((p) => p.user_id ?? [])));
}

/**
 * The hosts whose comments say "Host": the accounts on the line, or the
 * owner when the line names no account, such as one of typed names only.
 * Null when the event has no list: then every host who comments is one.
 */
export function hostsGuestsSee(event: { owner_id: string; hosts_shown?: unknown }): Set<string> | null {
  const onLine = accountsOnLine(event.hosts_shown);
  if (!onLine) return null;
  return onLine.size > 0 ? onLine : new Set([event.owner_id]);
}

/**
 * The list with only accounts that host the event kept as accounts, and only
 * the profiles in `profiles` kept linked. A name whose people all went stays
 * on the line as a name.
 */
export function keepOnlyHosts(
  hosts: ShownHost[],
  hostIds: ReadonlySet<string>,
  profiles: ReadonlySet<string> = new Set(),
): ShownHost[] {
  return hosts.map((h) => {
    const people = peopleOf(h);
    const kept = people.filter((p) => (p.user_id ? hostIds.has(p.user_id) : profiles.has(p.profile ?? "")));
    return kept.length === people.length ? h : withPeople(h.name, kept, h.link !== false);
  });
}

/** The profiles the list links to that aren't there as hosts. */
export function linkedProfiles(hosts: ShownHost[] | null): string[] {
  return (hosts ?? []).flatMap((h) => peopleOf(h).flatMap((p) => p.profile ?? []));
}

/**
 * Where the form starts: the saved list, or for an event from before it, the
 * saved text as one name. Empty when neither has anyone. Someone linked by
 * profile who has become a host since is on it as a host, unless their
 * account is on the line already.
 */
export function startingShownHosts(
  event: { hosted_by?: string | null; hosts_shown?: unknown } | null | undefined,
  hosts: LineHost[],
  people: LinkablePerson[] = [],
): ShownHost[] {
  const saved = readShownHosts(event?.hosts_shown);
  if (saved) {
    const onLine = new Set(saved.flatMap((h) => peopleOf(h).flatMap((p) => p.user_id ?? [])));
    const asHosts = saved.map((h): ShownHost => {
      let changed = false;
      const converted = peopleOf(h).flatMap((p): ShownPerson[] => {
        const host = p.profile ? hosts.find((other) => other.publicId === p.profile) : undefined;
        if (!host) return [p];
        changed = true;
        if (onLine.has(host.userId)) return [];
        onLine.add(host.userId);
        return [{ user_id: host.userId }];
      });
      return changed ? withPeople(h.name, converted, h.link !== false) : h;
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

// ── The name emails come from ────────────────────────────────

/** The most characters of the name a host's emails come from (events.email_name). */
export const MAX_EMAIL_NAME = 60;
/** A line this long or shorter is the name emails come from, unless the host picks one. Inboxes cut longer names. */
export const EMAIL_NAME_FITS = 32;

/** The name the host picked for their emails, cleaned, or null for none. */
export function readEmailName(value: unknown): string | null {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_EMAIL_NAME).trim() || null : null;
}

/**
 * The name a host's emails to guests come from, before "via Regibee": the
 * one the host picked as it is, or else the "Hosted by" line when it's short,
 * or its first name, with a capital first letter. Null when there's none of these, and the server uses the sender's
 * own name.
 */
export function emailName(event: { email_name?: string | null; hosted_by?: string | null; hosts_shown?: unknown }): string | null {
  const picked = readEmailName(event.email_name);
  if (picked) return picked;
  const line = cleanName(event.hosted_by);
  if (!line) return null;
  const name = line.length <= EMAIL_NAME_FITS ? line : (readShownHosts(event.hosts_shown)?.[0]?.name ?? line);
  // A sender's name starts with a capital, as "the grandparents" wouldn't in the middle of the line.
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// ── Linking a name to profiles, in the form ──────────────────

/** Someone a name on the line can link to, in the form's list. */
export interface LinkChoice {
  /** A host's user id, or anyone else's public id. */
  key: string;
  name: string;
  photoUrl: string | null;
  isHost: boolean;
}

/** Who this name links to, as LinkChoice keys. Empty for nobody. */
export function linkKeys(entry: ShownHost): string[] {
  const people = peopleOf(entry);
  return entry.link === false ? [] : people.map(personKey);
}

/** The first person this name links to, as a LinkChoice's key, or null. */
export function linkKey(entry: ShownHost): string | null {
  return linkKeys(entry)[0] ?? null;
}

/** Who the name at `index` can link to: the event's hosts first, then everyone else, leaving out anyone another name links to. */
export function linkChoices<H extends LineHost & { photoUrl?: string | null }>(
  list: ShownHost[],
  index: number,
  hosts: H[],
  people: LinkablePerson[],
): LinkChoice[] {
  const taken = new Set(list.flatMap((entry, i) => (i === index ? [] : linkKeys(entry))));
  const hostProfiles = new Set(hosts.map((h) => h.publicId));
  return [
    ...hosts.map((h) => ({ key: h.userId, name: h.name, photoUrl: h.photoUrl ?? null, isHost: true })),
    ...people
      .filter((p) => !hostProfiles.has(p.publicId))
      .map((p) => ({ key: p.publicId, name: p.name, photoUrl: p.photoUrl, isHost: false })),
  ].filter((choice) => !taken.has(choice.key));
}

/**
 * The list with the name at `index` linked to these people, in this order,
 * or to nobody. A name that was typed stays. An empty one takes the people's
 * names. Each account is on the line once, so one chosen here comes off any
 * other name.
 */
export function withLinks(list: ShownHost[], index: number, choices: LinkChoice[]): ShownHost[] {
  const chosenHosts = new Set(choices.filter((c) => c.isHost).map((c) => c.key));
  return list.map((entry, i): ShownHost => {
    if (i !== index) {
      const people = peopleOf(entry);
      const kept = people.filter((p) => !(p.user_id && chosenHosts.has(p.user_id)));
      return kept.length === people.length ? entry : withPeople(entry.name, kept, entry.link !== false);
    }
    // Hosts stay on the line as hosts, unlinked, so the form doesn't offer to add them again.
    if (choices.length === 0) return withPeople(entry.name, peopleOf(entry), false);
    const name = entry.name.trim() ? entry.name : hostedByText(choices);
    return withPeople(
      name,
      choices.map((c) => (c.isHost ? { user_id: c.key } : { profile: c.key })),
      true,
    );
  });
}

/** The list with the name at `index` linked to one person, or to nobody. */
export function withLink(list: ShownHost[], index: number, choice: LinkChoice | null): ShownHost[] {
  return withLinks(list, index, choice ? [choice] : []);
}

/** A profile a name can open, on the invitation. */
export interface LinkTarget {
  name: string;
  path: string;
  photoUrl: string | null;
}

/** Each person's profile, by user id or public id, for hostedByPeople. */
export function linkTargets(
  hosts: { userId: string; name: string; path: string; photoUrl?: string | null }[],
  people: LinkablePerson[],
): Map<string, LinkTarget> {
  return new Map([
    ...hosts.filter((h) => h.path).map((h) => [h.userId, { name: h.name, path: h.path, photoUrl: h.photoUrl ?? null }] as const),
    ...people.map((p) => [p.publicId, { name: p.name, path: p.path, photoUrl: p.photoUrl }] as const),
  ]);
}

/**
 * The line for the invitation, with links to each name's people who have a
 * profile in `targets`, by user id or public id. The server puts only the
 * profiles that may be linked there. Null when nobody links, and the
 * invitation shows hosted_by as text.
 */
export function hostedByPeople(hosts: ShownHost[] | null, targets: ReadonlyMap<string, LinkTarget>): HostedByPerson[] | null {
  if (!hosts?.length) return null;
  const line = hosts.map((h): HostedByPerson => {
    const linked = linkKeys(h).flatMap((key) => targets.get(key) ?? []);
    if (linked.length === 0) return { name: h.name, href: null };
    if (linked.length === 1) return { name: h.name, href: linked[0].path };
    return {
      name: h.name,
      href: linked[0].path,
      people: linked.map((t) => ({ name: t.name, href: t.path, photoUrl: t.photoUrl })),
    };
  });
  return line.some((p) => p.href) ? line : null;
}
