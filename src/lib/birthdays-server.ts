// Server-only: birthdays of the people someone follows, for the Following page
// and the daily reminder email. Birthdays come from gift profiles (see
// src/lib/gift-profile.ts): a person's own in profiles.gift_profile, and a
// child's in the settings of a list kept for them.
//
// A person's birthday goes to the followers they approved who see it on their
// profile: all of them, only their friends, or nobody when they keep it to
// themselves (the birthday's audience in src/lib/gift-profile.ts). "Everyone"
// reaches the same followers here, since nobody else follows them. A child's birthday goes to the approved followers
// of the parent who keeps the list, and only while that list is on the
// parent's profile, since that's where followers see it.
//
// A list its owner shows only to friends on their profile (profileAudience in
// src/lib/list-access.ts) goes only to friends here too: a follower who isn't
// a friend gets no link to it, and doesn't hear about a child's birthday kept
// on it.
//
// These read `follows` and `profiles` with the service-role client. They take
// raw user ids, so only call them with an id you got from auth, or from the
// cron job. Never export them from a "use server" file.

import { suspendedAmong, withoutSuspended } from "@/lib/suspensions-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { mutualFollowIds } from "@/lib/follows";
import { profileAudience } from "@/lib/list-access";
import { reminderOf, savedIdeasFor, type SavedIdeasForPerson } from "@/lib/gift-idea-people-server";
import { displayName, profilePath } from "@/lib/profile-link";
import { profilePhotoUrl } from "@/lib/profile-photos";
import { sendBirthdayReminder } from "@/lib/email";
import {
  BIRTHDAYS_AHEAD_DAYS,
  BIRTHDAY_REMINDER_DAYS,
  addDays,
  giftProfileAudiences,
  nextAnnualDate,
  parseGiftProfile,
  pickBirthdayList,
  sortBirthdays,
  type BirthdayListCandidate,
  type UpcomingBirthday,
} from "@/lib/gift-profile";

interface Person {
  id: string;
  public_id: string;
  full_name: string | null;
  /** Only the Friends tab reads it. Never sent on: see profilePhotoUrl. */
  avatar_url?: string | null;
  birthday: unknown;
  /** Who the person shows their birthday to. Null until they choose. */
  birthday_audience?: unknown;
}

// Only what the birthday code needs from a list's settings. The rest of
// settings holds the shipping address and payment handles, so it isn't read.
const LIST_COLUMNS =
  "id, slug, title, honoree_names, owner_id, registry_type, event_type, event_date, is_public, is_private, listed_on_profile, profile_audience, for_child:settings->for_child, child_birthday:settings->gift_profile->birthday";

interface ListedList extends BirthdayListCandidate {
  id: string;
  title: string;
  honoree_names: string | null;
  owner_id: string;
  child_birthday: unknown;
  is_public: boolean;
  is_private: boolean | null;
  listed_on_profile: boolean;
  profile_audience: string | null;
}

/** A birthday, and whose followers hear about it. */
interface BirthdaySubject extends UpcomingBirthday {
  /** Whose approved followers see this birthday. */
  ownerId: string;
  /** The birthday is on a list only the owner's friends see, so only they hear about it. */
  friendsOnly?: boolean;
  /** Where the owner's friends are sent, when it's a list other followers don't see. */
  forFriends?: Pick<UpcomingBirthday, "href" | "linkTo">;
}

/**
 * The birthday as one follower gets it, or null when it's only for friends
 * and they aren't one. `isFriend`: the owner follows them back, approved.
 */
function birthdayFor(subject: BirthdaySubject, isFriend: boolean): BirthdaySubject | null {
  if (subject.friendsOnly && !isFriend) return null;
  const { forFriends, ...rest } = subject;
  return isFriend && forFriends ? { ...rest, ...forFriends } : rest;
}

/** What the reader saved for the person whose birthday it is. A child's birthday isn't their parent's. */
function ideasFor(subject: BirthdaySubject, saved: SavedIdeasForPerson[]): Pick<UpcomingBirthday, "savedIdeas"> {
  const ideas = subject.parentName ? null : reminderOf(saved.find((person) => person.personId === subject.ownerId));
  return ideas ? { savedIdeas: ideas } : {};
}

/**
 * The birthdays of these people, and of the children whose lists they show on
 * their profiles, that fall on or before `until`.
 */
async function birthdaysOf(people: Person[], today: string, until: string): Promise<BirthdaySubject[]> {
  if (people.length === 0) return [];
  const byId = new Map(people.map((p) => [p.id, p]));

  const { data: listed, error } = await supabaseAdmin
    .from("registries")
    .select(LIST_COLUMNS)
    .in("owner_id", [...byId.keys()])
    .eq("listed_on_profile", true);
  if (error) console.error("[birthdays] Failed to read listed lists:", error);
  const lists = (listed ?? []) as unknown as ListedList[];
  const friendsOnly = (list: ListedList) => profileAudience(list) === "friends";

  const subjects: BirthdaySubject[] = [];
  const inRange = (date: string) => date <= until;

  for (const person of people) {
    const profile = parseGiftProfile({ birthday: person.birthday, audience: { birthday: person.birthday_audience } });
    if (!profile.birthday) continue;
    const audience = giftProfileAudiences(profile).birthday;
    if (audience === "private") continue;
    const date = nextAnnualDate(profile.birthday, today);
    if (!inRange(date)) continue;
    const theirs = lists.filter((l) => l.owner_id === person.id);
    // Every follower gets the best list they can all see. Friends get the
    // best of all the lists, when that's a different one. A birthday only
    // for friends links to the best of all the lists.
    const friendsList = pickBirthdayList(theirs, today);
    const forFriendsOnly = audience === "friends";
    const list = forFriendsOnly
      ? friendsList
      : pickBirthdayList(
          theirs.filter((l) => !friendsOnly(l)),
          today,
        );
    subjects.push({
      key: `${person.id}:${date}`,
      ownerId: person.id,
      name: displayName(person),
      publicId: person.public_id,
      photoUrl: profilePhotoUrl(person),
      date,
      href: list ? `/r/${list.slug}` : profilePath(person),
      linkTo: list ? "list" : "profile",
      ...(forFriendsOnly ? { friendsOnly: true } : {}),
      ...(friendsList && friendsList.slug !== list?.slug
        ? { forFriends: { href: `/r/${friendsList.slug}`, linkTo: "list" as const } }
        : {}),
    });
  }

  for (const list of lists) {
    if (list.for_child !== true || list.registry_type !== "personal") continue;
    const birthday = parseGiftProfile({ birthday: list.child_birthday }).birthday;
    const parent = byId.get(list.owner_id);
    if (!birthday || !parent) continue;
    const date = nextAnnualDate(birthday, today);
    if (!inRange(date)) continue;
    subjects.push({
      key: `list:${list.id}:${date}`,
      ownerId: list.owner_id,
      name: list.honoree_names?.trim() || list.title,
      date,
      href: `/r/${list.slug}`,
      linkTo: "list",
      parentName: displayName(parent),
      ...(friendsOnly(list) ? { friendsOnly: true } : {}),
    });
  }

  return sortBirthdays(subjects);
}

/**
 * Birthdays in the next 30 days of the people this account follows, who
 * approved them. For the Following page.
 */
export async function listUpcomingBirthdays(userId: string, today: string): Promise<UpcomingBirthday[]> {
  const { data, error } = await supabaseAdmin
    .from("follows")
    .select("person:profiles!follows_followee_id_fkey(id, public_id, full_name, avatar_url, birthday:gift_profile->birthday, birthday_audience:gift_profile->audience->birthday)")
    .eq("follower_id", userId)
    .eq("status", "approved");
  // Errors until 20261112062844_gift_profiles_and_birthday_reminders.sql has
  // run, which counts as no birthdays.
  if (error) return [];

  // Suspended accounts are left out (see "Support actions" in .claude/rules/support-view.md).
  const people = await withoutSuspended(
    ((data ?? []) as unknown as { person: Person | null }[])
      .map((row) => row.person)
      .filter((p): p is Person => Boolean(p)),
    (p) => p.id,
  );
  const [subjects, friendIds, saved] = await Promise.all([
    birthdaysOf(people, today, addDays(today, BIRTHDAYS_AHEAD_DAYS)),
    mutualFollowIds(
      userId,
      people.map((p) => p.id),
    ),
    savedIdeasFor(userId),
  ]);
  // ownerId stays on the server.
  return subjects
    .map((subject) => birthdayFor(subject, friendIds.has(subject.ownerId)))
    .filter((subject): subject is BirthdaySubject => subject !== null)
    .map((subject) => {
      const { ownerId: _ownerId, ...birthday } = subject;
      return { ...birthday, ...ideasFor(subject, saved) };
    });
}

// ── The daily reminder ───────────────────────────────────────────────────

const REMINDER_KIND = "birthday";
const KEEP_LOG_DAYS = 60;

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}

/**
 * Logs a reminder before it's sent. False when it was logged already, so a
 * second run, or a retry, never sends it twice. Also false if the log can't
 * be written, so nothing is sent unlogged.
 */
async function claim(subjectKey: string, userId: string): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from("reminder_log")
    .insert({ kind: REMINDER_KIND, subject_key: subjectKey, user_id: userId });
  if (error && error.code !== "23505") console.error("[birthdays] Failed to log a reminder:", error);
  return !error;
}

async function unclaim(subjectKeys: string[], userId: string) {
  await supabaseAdmin
    .from("reminder_log")
    .delete()
    .eq("kind", REMINDER_KIND)
    .eq("user_id", userId)
    .in("subject_key", subjectKeys);
}

/**
 * Run once a day by /api/cron/birthdays. Emails each approved follower about
 * the birthdays exactly 10 days away, in one email per follower. Followers who
 * turned birthday emails off on their Account page don't get one.
 */
export async function processBirthdayReminders(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const target = addDays(today, BIRTHDAY_REMINDER_DAYS);
  const month = String(Number(target.slice(5, 7)));

  // Everyone with a birthday in the target's month: a short list, checked
  // exactly below. A February 29 birthday is on February 28 in other years.
  const [{ data: people, error: peopleError }, { data: childLists, error: childError }] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, public_id, full_name, birthday:gift_profile->birthday, birthday_audience:gift_profile->audience->birthday")
      .eq("gift_profile->birthday->>month", month),
    supabaseAdmin
      .from("registries")
      .select("owner_id")
      .eq("listed_on_profile", true)
      .eq("registry_type", "personal")
      .eq("settings->>for_child", "true")
      .eq("settings->gift_profile->birthday->>month", month),
  ]);
  if (peopleError) throw peopleError;
  if (childError) throw childError;

  // Parents of children with a birthday that month, so birthdaysOf finds the
  // children's lists, even when the parent's own birthday is another month.
  const owners = new Map(((people ?? []) as unknown as Person[]).map((p) => [p.id, p]));
  const parentIds = [...new Set((childLists ?? []).map((l) => l.owner_id as string))].filter(
    (id) => !owners.has(id),
  );
  if (parentIds.length > 0) {
    const { data: parents } = await supabaseAdmin
      .from("profiles")
      .select("id, public_id, full_name")
      .in("id", parentIds);
    // Their own birthday isn't this month, so it's left off.
    for (const p of parents ?? []) owners.set(p.id as string, { ...(p as Omit<Person, "birthday">), birthday: null });
  }

  // No reminders about a suspended account's birthday, or its lists'.
  for (const id of await suspendedAmong(owners.keys())) owners.delete(id);
  const subjects = (await birthdaysOf([...owners.values()], today, target)).filter((s) => s.date === target);
  if (subjects.length === 0) return { birthdays: 0, sent: 0, failed: 0 };

  const { data: followRows, error: followsError } = await supabaseAdmin
    .from("follows")
    .select("followee_id, follower:profiles!follows_follower_id_fkey(id, full_name, email_birthday_reminders)")
    .in("followee_id", [...new Set(subjects.map((s) => s.ownerId))])
    .eq("status", "approved");
  if (followsError) throw followsError;

  type FollowRow = {
    followee_id: string;
    follower: { id: string; full_name: string | null; email_birthday_reminders: boolean } | null;
  };
  const follows = ((followRows ?? []) as unknown as FollowRow[]).filter(
    (row) => row.follower && row.follower.email_birthday_reminders !== false,
  );

  // The followers each owner follows back, approved: their friends. Only read
  // when a birthday depends on it.
  const friendPairs = new Set<string>();
  const ownersWithFriendLists = [
    ...new Set(subjects.filter((s) => s.friendsOnly || s.forFriends).map((s) => s.ownerId)),
  ];
  if (ownersWithFriendLists.length > 0) {
    const { data: backRows, error: backError } = await supabaseAdmin
      .from("follows")
      .select("follower_id, followee_id")
      .in("follower_id", ownersWithFriendLists)
      .eq("status", "approved");
    if (backError) throw backError;
    for (const row of backRows ?? []) friendPairs.add(`${row.follower_id}:${row.followee_id}`);
  }

  const byFollower = new Map<string, { name: string | null; subjects: BirthdaySubject[] }>();
  for (const row of follows) {
    const follower = row.follower!;
    const isFriend = friendPairs.has(`${row.followee_id}:${follower.id}`);
    const theirs = subjects
      .filter((s) => s.ownerId === row.followee_id)
      .map((s) => birthdayFor(s, isFriend))
      .filter((s): s is BirthdaySubject => s !== null);
    if (theirs.length === 0) continue;
    const entry = byFollower.get(follower.id) ?? { name: follower.full_name, subjects: [] };
    entry.subjects.push(...theirs);
    byFollower.set(follower.id, entry);
  }

  let sent = 0;
  let failed = 0;
  for (const [followerId, { name, subjects: theirs }] of byFollower) {
    const { data } = await supabaseAdmin.auth.admin.getUserById(followerId);
    const email = data?.user?.email;
    if (!email || data.user?.is_anonymous) continue;

    const claimed: BirthdaySubject[] = [];
    for (const subject of theirs) {
      if (await claim(subject.key, followerId)) claimed.push(subject);
    }
    if (claimed.length === 0) continue;

    // The follower's own gift ideas for them, as a count. The email goes only to the follower.
    const saved = await savedIdeasFor(followerId);
    const ok = await sendBirthdayReminder({
      toEmail: email,
      toName: name?.trim() || null,
      days: BIRTHDAY_REMINDER_DAYS,
      birthdays: sortBirthdays(claimed).map((s) => ({
        name: s.name,
        date: s.date,
        parentName: s.parentName,
        linkUrl: `${siteUrl()}${s.href}`,
        linkTo: s.linkTo,
        ...ideasFor(s, saved),
      })),
      ideasUrl: `${siteUrl()}/dashboard/saved/ideas`,
      settingsUrl: `${siteUrl()}/dashboard/account#birthday-emails`,
    });
    if (ok) {
      sent++;
    } else {
      failed++;
      // Let a second run today try again.
      await unclaim(
        claimed.map((s) => s.key),
        followerId,
      );
    }
  }

  // Old rows aren't needed: each key has the birthday's date in it.
  const cutoff = new Date(now.getTime() - KEEP_LOG_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await supabaseAdmin.from("reminder_log").delete().eq("kind", REMINDER_KIND).lt("sent_at", cutoff);

  return { birthdays: subjects.length, sent, failed };
}
