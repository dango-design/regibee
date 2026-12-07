// What the Events tab, an event's page, the event form, the "Start something
// new" picker and a group's page show. The website's pages and the phone app
// (src/app/api/app/data) both load them here, so they show the same thing.
//
// Server-only: these read with the service-role client after checking who's
// asking, the same way the pages always have.

import { designCardUrl, getEventSends, senderName, sendContextFor } from "@/lib/event-sends-server";
import { eventEmailDetails } from "@/lib/email";
import { emailStopped, withStopped } from "@/lib/email-bounces";
import { familyProgress, membersForHost, membersWithEmails } from "@/lib/family-emails";
import { isPartyMemberId, partyWithEmails, storedParty } from "@/lib/rsvp-party";
import { isHousehold } from "@/lib/households";
import { getFamilyEmailRows, getGroupEmailRows, rowsByGroupMember, rowsByGuest } from "@/lib/family-emails-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getViewer } from "@/lib/viewer";
import { getSupportViewer } from "@/lib/support";
import type { EventDetails } from "@/lib/events";
import { loadInvitationComments } from "@/lib/event-comments-server";
import {
  eventTypeLabel,
  exchangeStatus,
  formatEventTime,
  formatShortEventDate,
  guestForHost,
  summarizeRsvps,
} from "@/lib/events";
import {
  getEventForEditor,
  getEventForManager,
  getEventGuests,
  getEventRequests,
  getEventHosts,
  getEventMessages,
  getEventRegistries,
  getExchangeExclusions,
  getGiftExchange,
  getHostInvites,
  getManageableRegistries,
  getPendingListRequests,
  getSignupSheet,
  listEventsForUser,
  listHostInvitesForUser,
  listInvitedEventsForUser,
  listLinkedEventsForUser,
  listOtherEventsForCopy,
} from "@/lib/events-server";
import { getGroupForOwner, getGroupMembers, listGroupEvents, listGroupRegistries, listGroupsForOwner } from "@/lib/groups-server";
import { listFollowedAccounts, mutualFollowIds } from "@/lib/follows";
import { displayName, profilePath } from "@/lib/profile-link";
import { showEmailTo } from "@/lib/guest-emails";
import { guestFollowsFor } from "@/lib/guest-follows";
import { audienceCounts as countAudiences, MESSAGE_AUDIENCES, messageRecipients, type MessageAudience } from "@/lib/event-updates";
import { answerCounts, storedQuestions } from "@/lib/rsvp-questions";
import { bandIcon, eventDesign } from "@/lib/event-design";
import { countsByTag } from "@/lib/guest-tags";
import { getEventTags, withTagIds } from "@/lib/guest-tags-server";
import { claimsByGuest, describeClaim, hidesAddressUntilSignup, signupRowsForHost, withAddressFor } from "@/lib/signups";
import { canEditEvent, type EventHostRole } from "@/lib/event-host-roles";
import type {
  EventFormData,
  EventFormHost,
  EventPageData,
  EventsTabCard,
  EventsTabData,
  EventsTabHostInvite,
  EventsTabInvite,
  GroupPageData,
  PlanPickerData,
} from "@/lib/events-page-types";

export type * from "@/lib/events-page-types";

/**
 * The Events tab: events you host, events you're invited to, other people's
 * events that link your lists, and your groups.
 */
export async function loadEventsTab(): Promise<EventsTabData | null> {
  // Guests (anonymous sessions) don't have events.
  const viewer = await getViewer();
  if (!viewer) return null;

  // YYYY-MM-DD in UTC, like the other dashboard tabs.
  const today = new Date().toISOString().slice(0, 10);
  // Invitations to the account's email count only once it's confirmed.
  const account = { id: viewer.id, email: viewer.email_confirmed_at ? (viewer.email ?? null) : null };
  const [events, invitedEvents, linkedEvents, groups, pendingHostInvites] = await Promise.all([
    listEventsForUser(viewer.id),
    listInvitedEventsForUser(account),
    listLinkedEventsForUser(viewer.id),
    listGroupsForOwner(viewer.id),
    listHostInvitesForUser(account, today),
  ]);
  const hostInvites: EventsTabHostInvite[] = pendingHostInvites.map((invite) => ({
    id: invite.id,
    token: invite.token,
    title: invite.eventTitle,
    dateText: invite.eventDate ? formatShortEventDate(invite.eventDate) : null,
    inviterName: invite.inviterName,
  }));

  const upcoming: EventsTabCard[] = [];
  const past: EventsTabCard[] = [];
  for (const event of events) {
    const card: EventsTabCard = {
      id: event.id,
      slug: event.slug,
      title: event.title,
      eventType: event.event_type,
      eventDate: event.event_date,
      time: formatEventTime(event),
      imageUrl: event.image_url,
      themeColor: event.theme_color ?? null,
      headerPattern: event.header_pattern ?? null,
      icon: bandIcon(eventDesign(event.design), event.event_type),
      summary: summarizeRsvps(event.event_guests),
      coHost: event.owner_id !== viewer.id,
      cancelled: Boolean(event.cancelled_at),
    };
    if (event.event_date && event.event_date < today) past.push(card);
    else upcoming.push(card);
  }
  const invited: EventsTabInvite[] = [];
  const invitedPast: EventsTabInvite[] = [];
  for (const event of invitedEvents) {
    const invite: EventsTabInvite = {
      id: event.id,
      slug: event.slug,
      title: event.title,
      eventType: event.event_type,
      eventDate: event.event_date,
      time: formatEventTime(event),
      imageUrl: event.image_url,
      themeColor: event.theme_color ?? null,
      headerPattern: event.header_pattern ?? null,
      icon: bandIcon(eventDesign(event.design), event.event_type),
      hostedBy: event.hosted_by,
      rsvp: event.rsvp_status,
      guestToken: event.guest_token,
      cancelled: Boolean(event.cancelled_at),
    };
    if (event.event_date && event.event_date < today) invitedPast.push(invite);
    else invited.push(invite);
  }

  // The lists come soonest first, with no-date events last. Past events read
  // better most recent first.
  past.reverse();
  invitedPast.reverse();

  // An event you're invited to shows under Invited, with your reply, even
  // when it also links your list.
  const invitedIds = new Set(invitedEvents.map((event) => event.id));
  const linked = linkedEvents
    .filter((event) => !event.event_date || event.event_date >= today)
    .filter((event) => !invitedIds.has(event.id))
    .map((event) => ({
      id: event.id,
      slug: event.slug,
      title: event.title,
      dateText: event.event_date ? formatShortEventDate(event.event_date) : null,
      registryTitles: event.registryTitles,
    }));

  return { upcoming, past, invited, invitedPast, linked, hostInvites, groups, today };
}

/**
 * An event's manage page, for its owner and co-hosts. Null for anyone else.
 * A co-host who can only view gets it too, with `role: "view"` and less in it.
 */
export async function loadEventPage(eventId: string): Promise<EventPageData | null> {
  const viewer = await getViewer();
  if (!viewer) return null;
  const found = await getEventForManager(eventId, viewer.id);
  if (!found) return null;
  return buildEventPage(found.event, found.role, { id: viewer.id, email: viewer.email ?? null });
}

/**
 * An event's manage page as its owner sees it, for the support team's
 * read-only page (src/app/(protected)/support/events/[eventId]/page.tsx).
 * Null unless the signed-in account is on the support team, or when the
 * event doesn't exist.
 *
 * Not in src/lib/app-loaders.ts: the phone app has no support pages.
 */
export async function loadEventPageForSupport(eventId: string): Promise<EventPageData | null> {
  if (!(await getSupportViewer())) return null;
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) return null;
  const { data: event } = await supabaseAdmin.from("events").select("*").eq("id", eventId).maybeSingle();
  if (!event) return null;
  const ownerId = event.owner_id as string;
  const { data: owner } = await supabaseAdmin.auth.admin.getUserById(ownerId);
  return buildEventPage(event as EventDetails, "owner", { id: ownerId, email: owner?.user?.email ?? null });
}

/**
 * A guest as a co-host who can only view sees them: without their RSVP link,
 * which would let them answer as the guest, or their phone number, which is
 * only for texting the invitation.
 */
function guestForViewer<T extends { token: string; phone?: string | null }>(guest: T): T {
  return { ...guest, token: "", phone: null };
}

/** Whose view of the event to build, once the caller has checked access. */
async function buildEventPage(
  event: EventDetails,
  role: EventHostRole,
  viewer: { id: string; email: string | null },
): Promise<EventPageData> {
  const isOwner = role === "owner";
  const canEdit = canEditEvent(role);

  const [untaggedGuests, registries, exchange, exclusions, hosts, invites, copySources, groups, listRequests, signupSheet, messages, followed, comments, guestTags, requests, familyRows] =
    await Promise.all([
      getEventGuests(event.id),
      getEventRegistries(event.id),
      getGiftExchange(event.id),
      getExchangeExclusions(event.id),
      getEventHosts(event),
      getHostInvites(event.id),
      listOtherEventsForCopy(viewer.id, event.id),
      listGroupsForOwner(viewer.id),
      getPendingListRequests(event.id),
      getSignupSheet(event.id),
      getEventMessages(event.id, 12),
      listFollowedAccounts(viewer.id),
      loadInvitationComments(event, { guestId: null, hostId: viewer.id, readOnly: !canEdit, hostPage: true }),
      // Guest tags are for hosts only, and this page is only built for them
      // (src/lib/guest-tags.ts).
      getEventTags(event.id),
      getEventRequests(event.id),
      // Each family person's own address, for hosts only (src/lib/family-emails.ts).
      getFamilyEmailRows(event.id).then(rowsByGuest),
    ]);
  const allGuests = withTagIds(untaggedGuests, guestTags.byGuest);
  // A guest invited from a follow shows their email only to a host they
  // follow both ways (src/lib/guest-emails.ts).
  const [mutualIds, follows] = await Promise.all([
    mutualFollowIds(
      viewer.id,
      allGuests.map((g) => g.profile_id),
    ),
    // The Follow button beside each guest who has an account this host may
    // be shown (src/lib/guest-follow-rules.ts).
    guestFollowsFor(viewer.id, allGuests, "host"),
  ]);
  const guestAccounts = new Set(allGuests.map((g) => g.profile_id).filter(Boolean));
  // Worked out before the guests are trimmed for the host, since it needs the pairs.
  const status = exchange ? exchangeStatus(allGuests, exchange) : null;
  // What each guest signed up for, as their row on the guest list shows it.
  const signupsByGuest = signupSheet
    ? Object.fromEntries([...claimsByGuest(signupSheet)].map(([id, claims]) => [id, claims.map(describeClaim)]))
    : undefined;
  // How many guests each "Message guests" choice holds, and how many of them
  // have an email address and get it.
  // Guests whose address Regibee stopped emailing are counted apart.
  const flagged = withStopped(allGuests, event);
  const counted = countAudiences(flagged);
  const audienceKeys = Object.keys(counted) as MessageAudience[];
  const audienceCounts = Object.fromEntries(audienceKeys.map((a) => [a, counted[a].emailed])) as Record<
    MessageAudience,
    number
  >;
  const audienceTotals = Object.fromEntries(audienceKeys.map((a) => [a, counted[a].total])) as Record<
    MessageAudience,
    number
  >;
  const audienceStopped = Object.fromEntries(audienceKeys.map((a) => [a, counted[a].stopped])) as Record<
    MessageAudience,
    number
  >;
  // The same counts among the guests with each tag, for a message to a tag.
  const tagAudienceCounts = countsByTag(
    flagged,
    guestTags.tags,
    Object.keys(MESSAGE_AUDIENCES) as MessageAudience[],
    (list, a) => messageRecipients(list, a).length,
  );
  // A message to one guest says who, by their name on the list now.
  const guestNames = new Map(allGuests.map((g) => [g.id, g.name]));
  // The emails hosts sent to picked guests, and what the composer needs
  // (src/lib/event-sends.ts).
  const sendContext = sendContextFor(event, {
    registries: registries.length,
    signup: Boolean(signupSheet),
    exchange,
  });
  const [sends, hostName] = await Promise.all([getEventSends(event.id, sendContext), senderName(event, viewer.id)]);

  return {
    event,
    isOwner,
    role,
    viewerId: viewer.id,
    replyToEmail: viewer.email,
    // The host never sees who drew whom, or the wishlists and addresses guests
    // were told only their Secret Santa sees.
    guests: allGuests.map((g) => {
      // A family's people with their own address, and the row as far as any
      // of its addresses got (src/lib/family-emails.ts).
      const rows = familyRows.get(g.id) ?? [];
      const host = familyProgress(showEmailTo(guestForHost(g), viewer.id, mutualIds), rows);
      return {
        ...(canEdit ? host : guestForViewer(host)),
        ...(rows.length > 0 && { members: membersForHost(g.members, rows, event) }),
        // The people the guest brings, with the addresses the guest gave them (src/lib/rsvp-party.ts).
        ...(rows.some((row) => isPartyMemberId(row.member_id)) && { party: partyWithEmails(storedParty(g.party), rows) }),
        follow: follows.get(g.id) ?? null,
        // Whether Regibee has stopped emailing the guest's address (src/lib/email-bounces.ts).
        email_stopped: emailStopped(g, event),
      };
    }),
    // Kept apart from `guests`, so older app builds never see a request.
    requests: requests.map((r) => (canEdit ? guestForHost(r) : guestForViewer(guestForHost(r)))),
    registries: registries.map((r) => ({ id: r.id, slug: r.slug, title: r.title, honoree: r.honoree })),
    exchange,
    exchangeStatus: status,
    exclusions,
    hosts,
    // A co-host who can only view doesn't see invitation links, which
    // would let them co-host as someone else, or anything they'd only use
    // to change the event.
    invites: canEdit ? invites : [],
    copySources: canEdit ? copySources : [],
    groups: canEdit ? groups : [],
    listRequests,
    signupSheet: signupSheet ? { sheet: signupSheet.sheet, rows: signupRowsForHost(signupSheet, allGuests) } : null,
    signupsByGuest,
    mealTrain: hidesAddressUntilSignup(event.event_type),
    questions: storedQuestions(event.rsvp_questions),
    audienceCounts,
    audienceTotals,
    audienceStopped,
    tags: guestTags.tags,
    tagAudienceCounts,
    messages: messages.map((m) =>
      m.audience === "guest" ? { ...m, guest_name: (m.guest_id && guestNames.get(m.guest_id)) || null } : m,
    ),
    time: formatEventTime(event),
    typeLabel: eventTypeLabel(event.event_type),
    comments,
    sends,
    sendSetup: {
      context: sendContext,
      // Nobody has signed up from an invitation yet, so a meal train's address stays out.
      details: eventEmailDetails(withAddressFor(event, false), exchange, signupSheet?.sheet.title ?? null),
      hostName,
      designUrl: designCardUrl(event),
      gifts: { titles: registries.map((r) => r.title), note: event.gift_note ?? null },
    },
    followedPeople: (canEdit ? followed : []).map((person) => ({
      publicId: person.public_id,
      name: displayName(person),
      mutual: person.mutual,
      onList: guestAccounts.has(person.id),
    })),
  };
}

/** Whether the event has a sign-up sheet, for the form's list of the invitation's sections. */
async function hasSignupSheet(eventId: string): Promise<boolean> {
  const { count } = await supabaseAdmin
    .from("signup_sheets")
    .select("event_id", { count: "exact", head: true })
    .eq("event_id", eventId);
  return (count ?? 0) > 0;
}

/** How many guests answered each RSVP question, for the warning before one is removed. Requests don't count. */
async function getAnswerCounts(eventId: string): Promise<Record<string, number>> {
  const { data } = await supabaseAdmin
    .from("event_guests")
    .select("answers")
    .eq("event_id", eventId)
    .not("answers", "is", null)
    .not("rsvp_status", "in", "(requested,declined)");
  return answerCounts((data ?? []).map((row) => row.answers));
}

/**
 * Who the form's "Hosted by" can name as accounts: the event's owner and
 * co-hosts, or for a new event, the person making it.
 */
async function formHosts(event: EventDetails | null, viewerId: string): Promise<EventFormHost[]> {
  if (event) {
    return (await getEventHosts(event)).map((h) => ({
      userId: h.userId,
      name: h.name,
      isOwner: h.isOwner,
      isYou: h.userId === viewerId,
      path: h.path,
    }));
  }
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("public_id, full_name")
    .eq("id", viewerId)
    .maybeSingle();
  if (!profile) return [];
  return [{ userId: viewerId, name: displayName(profile), isOwner: true, isYou: true, path: profilePath(profile) }];
}

/**
 * The event form: the lists you could link, and for an existing event, its
 * details, linked lists and gift exchange. Null when you can't edit the event.
 */
export async function loadEventForm(eventId?: string | null): Promise<EventFormData | null> {
  const viewer = await getViewer();
  if (!viewer) return null;
  if (!eventId) {
    const [registries, hosts] = await Promise.all([getManageableRegistries(viewer.id), formHosts(null, viewer.id)]);
    return { registries, hosts, event: null, linkedRegistries: [], exchange: null };
  }

  // The edit form is only for hosts who can change the event.
  const found = await getEventForEditor(eventId, viewer.id);
  if (!found) return null;
  const [registries, linked, exchange, hasSignup, hosts, answered] = await Promise.all([
    getManageableRegistries(viewer.id),
    getEventRegistries(found.event.id),
    getGiftExchange(found.event.id),
    hasSignupSheet(found.event.id),
    formHosts(found.event, viewer.id),
    getAnswerCounts(found.event.id),
  ]);
  return {
    hosts,
    registries,
    event: found.event,
    linkedRegistries: linked.map((r) => ({ id: r.id, title: r.title, honoree: r.honoree })),
    exchange,
    hasSignup,
    answerCounts: answered,
  };
}

/**
 * An event's edit page as its owner sees it, for the support team
 * (/support/events/[eventId]/edit). The lists to pick from are the owner's.
 * Null for anyone not on the support team. See "Support view" in CLAUDE.md.
 */
export async function loadEventFormForSupport(eventId: string): Promise<(EventFormData & { event: EventDetails }) | null> {
  if (!(await getSupportViewer())) return null;
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) return null;
  const { data } = await supabaseAdmin.from("events").select("*").eq("id", eventId).maybeSingle();
  if (!data) return null;
  const event = data as EventDetails;
  const [registries, linked, exchange, hasSignup, hosts, answered] = await Promise.all([
    getManageableRegistries(event.owner_id),
    getEventRegistries(event.id),
    getGiftExchange(event.id),
    hasSignupSheet(event.id),
    // As the owner sees it.
    formHosts(event, event.owner_id),
    getAnswerCounts(event.id),
  ]);
  return {
    hosts,
    registries,
    event,
    linkedRegistries: linked.map((r) => ({ id: r.id, title: r.title, honoree: r.honoree })),
    exchange,
    hasSignup,
    answerCounts: answered,
  };
}

/** "Start something new": your first name, for suggested titles, and the lists you can link. */
export async function loadPlanPicker(): Promise<PlanPickerData | null> {
  const viewer = await getViewer();
  if (!viewer) return null;
  const [{ data: profile }, myLists] = await Promise.all([
    supabaseAdmin.from("profiles").select("full_name").eq("id", viewer.id).maybeSingle(),
    getManageableRegistries(viewer.id),
  ]);
  const myName = ((profile?.full_name as string | null) ?? "").trim().split(/\s+/)[0] ?? "";
  return { myName, myLists };
}

/** A group's page. Only its owner can open it. */
export async function loadGroupPage(groupId: string): Promise<GroupPageData | null> {
  const viewer = await getViewer();
  if (!viewer) return null;
  const group = await getGroupForOwner(groupId, viewer.id);
  if (!group) return null;
  return buildGroupPage(group, viewer.id);
}

/**
 * A group's page as its owner sees it, for the support team
 * (/support/groups/[groupId]). Null for anyone not on the support team.
 * See "Support view" in CLAUDE.md.
 */
export async function loadGroupPageForSupport(
  groupId: string,
): Promise<{ page: GroupPageData; ownerId: string } | null> {
  if (!(await getSupportViewer())) return null;
  if (!/^[0-9a-f-]{36}$/i.test(groupId)) return null;
  const { data: row } = await supabaseAdmin.from("groups").select("owner_id").eq("id", groupId).maybeSingle();
  if (!row) return null;
  const ownerId = row.owner_id as string;
  const group = await getGroupForOwner(groupId, ownerId);
  if (!group) return null;
  return { page: await buildGroupPage(group, ownerId), ownerId };
}

/** A group's page for its owner, once the caller has checked access. */
async function buildGroupPage(group: { id: string; name: string }, ownerId: string): Promise<GroupPageData> {
  const viewer = { id: ownerId };
  const [members, groupEvents, sharedLists, familyRows] = await Promise.all([
    getGroupMembers(group.id),
    listGroupEvents(group.id),
    listGroupRegistries(group.id),
    getGroupEmailRows(group.id).then(rowsByGroupMember),
  ]);
  const mutualIds = await mutualFollowIds(
    viewer.id,
    members.map((m) => m.profile_id),
  );
  // Only events this person still hosts. A co-host who was removed doesn't
  // keep seeing the event here.
  const hosted = await Promise.all(groupEvents.map((e) => getEventForManager(e.id, viewer.id)));
  return {
    group: { id: group.id, name: group.name },
    members: members.map((m) => {
      const shown = showEmailTo({ id: m.id, name: m.name, email: m.email, profile_id: m.profile_id }, viewer.id, mutualIds);
      // A family's people, with each one's own address: only the group's
      // owner (and the support team) gets this page.
      const people = membersWithEmails(m.members, familyRows.get(m.id) ?? []);
      return isHousehold(people) ? { ...shown, members: people } : shown;
    }),
    events: groupEvents.filter((_, index) => hosted[index] !== null),
    sharedLists,
  };
}
