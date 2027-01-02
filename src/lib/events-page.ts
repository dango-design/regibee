// What the Events tab, an event's page, the event form, the "Start something
// new" picker and a group's page show. The website's pages and the phone app
// (src/app/api/app/data) both load them here, so they show the same thing.
//
// Server-only: these read with the service-role client after checking who's
// asking, the same way the pages always have.

import { designCardUrl } from "@/lib/share-links-server";
import { eventEmailColors } from "@/lib/event-email-colors";
import { getEventSends, senderName, senderNames, sendContextFor, sendGifts } from "@/lib/event-sends-server";
import { eventEmailDetails, eventForGuest } from "@/lib/email";
import { emailStopped, withStopped } from "@/lib/email-bounces";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getViewer } from "@/lib/viewer";
import { viewerTimeZone } from "@/lib/viewer-today";
import { getSupportViewer } from "@/lib/support";
import type { EventDetails } from "@/lib/events";
import { loadGuestComments, loadInvitationComments } from "@/lib/event-comments-server";
import { loadEventAlbum } from "@/lib/event-photos-server";
import { guestMessages } from "@/lib/guest-messages";
import {
  eventTypeLabel,
  exchangeStatus,
  formatEventTime,
  formatShortEventDate,
  guestForHost,
  summarizeRsvps,
} from "@/lib/events";
import {
  asLinkable,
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
  linkableProfiles,
  listEventsForUser,
  listHostInvitesForUser,
  listInvitedEventsForUser,
  listLinkedEventsForUser,
  listOtherEventsForCopy,
} from "@/lib/events-server";
import { getGroupForOwner, getGroupMembers, listGroupEvents, listGroupRegistries, listGroupsForOwner } from "@/lib/groups-server";
import { listFollowedAccounts, mutualFollowIds, type FollowedAccount } from "@/lib/follows";
import { displayName, profilePath } from "@/lib/profile-link";
import { profilePhotoUrl } from "@/lib/profile-photos";
import { showEmailTo } from "@/lib/guest-emails";
import { guestFollowsFor } from "@/lib/guest-follows";
import { accountsToCheck, guestHistories } from "@/lib/guest-history";
import { otherHostedGuests } from "@/lib/guest-history-server";
import { loadGuestGifts } from "@/lib/guest-gifts-server";
import { audienceCounts as countAudiences, autoReminderDate, dateIn, MESSAGE_AUDIENCES, messageRecipients, type MessageAudience } from "@/lib/event-updates";
import { answerCounts, storedQuestions } from "@/lib/rsvp-questions";
import { eventCardLook } from "@/lib/event-design";
import { eventProgress } from "@/lib/event-times";
import { countsByTag } from "@/lib/guest-tags";
import { getEventTags, withTagIds } from "@/lib/guest-tags-server";
import { getRsvpChanges } from "@/lib/rsvp-changes-server";
import { claimsByGuest, describeClaim, hidesAddressUntilSignup, signupForPreview, signupRowsForHost, withAddressFor } from "@/lib/signups";
import { claimsThatEmail } from "@/lib/signup-removals";
import { isAnythingPlanned, planFromSaved } from "@/lib/event-planning";
import { getSavedPlan, loadEventPlan, NO_PLAN_YET } from "@/lib/event-planning-server";
import { canAddGuests, canEditEvent, canManageGuests, changeableGuestIds, type EventHostRole } from "@/lib/event-host-roles";
import { linkedProfiles, readShownHosts, type LinkablePerson } from "@/lib/shown-hosts";
import { orderGuests } from "@/lib/guest-order";
import type { InvitationSignup } from "@/lib/invitation-page-types";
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

  const now = new Date();
  const zone = await viewerTimeZone();
  const today = dateIn(zone, now);
  const isOver = (event: Parameters<typeof eventProgress>[0]) => eventProgress(event, now, zone) === "over";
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
      ...eventCardLook(event),
      summary: summarizeRsvps(event.event_guests),
      coHost: event.owner_id !== viewer.id,
      cancelled: Boolean(event.cancelled_at),
    };
    if (isOver(event)) past.push(card);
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
      ...eventCardLook(event),
      hostedBy: event.hosted_by,
      rsvp: event.rsvp_status,
      guestToken: event.guest_token,
      cancelled: Boolean(event.cancelled_at),
    };
    if (isOver(event)) invitedPast.push(invite);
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
    .filter((event) => !isOver(event))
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
 * A co-host who can't do everything gets it too, with their role and less in
 * it (src/lib/event-host-roles.ts).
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
 * A guest as a co-host who can't change them sees them: without their RSVP link,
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
  const managesGuests = canManageGuests(role);
  const addsGuests = canAddGuests(role);

  const [untaggedGuests, registries, exchange, exclusions, hosts, invites, copySources, groups, listRequests, signupSheet, messages, followed, comments, album, guestTags, requests, guestComments, otherEvents, rsvpChanges, savedPlan] =
    await Promise.all([
      getEventGuests(event.id),
      getEventRegistries(event.id, { withOwnerIds: true }),
      getGiftExchange(event.id),
      getExchangeExclusions(event.id),
      getEventHosts(event),
      getHostInvites(event.id),
      listOtherEventsForCopy(viewer.id, event.id),
      listGroupsForOwner(viewer.id),
      getPendingListRequests(event.id),
      getSignupSheet(event.id),
      getEventMessages(event.id, 40),
      listFollowedAccounts(viewer.id),
      loadInvitationComments(event, { guestId: null, hostId: viewer.id, readOnly: !managesGuests, hostPage: true }),
      loadEventAlbum(event, { guestId: null, hostId: viewer.id, readOnly: !managesGuests }),
      // Guest tags are for hosts only, and this page is only built for them
      // (src/lib/guest-tags.ts).
      getEventTags(event.id),
      getEventRequests(event.id),
      // Each guest's comments, for the message on their row of the guest list.
      loadGuestComments(event.id),
      // Only events this viewer hosts too, for a guest's details
      // (src/lib/guest-history.ts). A co-host who can only view has no details to open.
      addsGuests ? otherHostedGuests(viewer.id, event.id) : { events: [], rows: [] },
      // Which answers a host set, and who (src/lib/rsvp-changes.ts).
      getRsvpChanges(event.id, viewer.id),
      // The hosts' plan, when one of them has started it. This page is only built for hosts.
      // Without one the Planning tab still shows, empty.
      getSavedPlan(event.id),
    ]);
  // In the hosts' order, each family together (src/lib/guest-order.ts).
  const allGuests = withTagIds(orderGuests(untaggedGuests, event.guest_order), guestTags.byGuest);
  // The guests this host can change: all of them, the ones they added, or none.
  // Requests to join are passed too, so a family with one waiting isn't theirs.
  const changeable = changeableGuestIds(role, viewer.id, [...untaggedGuests, ...requests]);
  // A guest invited from a follow shows their email only to a host they
  // follow both ways (src/lib/guest-emails.ts).
  const [mutualIds, follows, linkable] = await Promise.all([
    mutualFollowIds(viewer.id, [
      ...allGuests.map((g) => g.profile_id),
      ...accountsToCheck(allGuests, otherEvents.rows),
    ]),
    // The Follow button beside each guest who has an account this host may
    // be shown (src/lib/guest-follow-rules.ts).
    guestFollowsFor(viewer.id, allGuests, "host"),
    canEdit
      ? formLinkable(
          event,
          hosts.map((h) => h.userId),
          followed,
        )
      : [],
  ]);
  // Which of the viewer's other events each guest was invited to, and their answers.
  const histories = guestHistories(allGuests, otherEvents.events, otherEvents.rows, {
    id: viewer.id,
    mutualIds,
    today: new Date().toISOString().slice(0, 10),
  });
  // The message each guest left with their RSVP, or else their newest comment.
  const messagesByGuest = guestMessages(allGuests, guestComments);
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
  const autoReminder = autoReminderDate(event);
  const signupTitle = signupSheet?.sheet.title ?? null;
  const [allSends, hostName, automaticHostName, messageSender, gifts, plan] = await Promise.all([
    getEventSends(event, sendContext, { id: viewer.id, role }),
    senderName(event, viewer.id),
    senderName(event, null),
    senderNames(event, messages.map((m) => m.sent_by)),
    // What each guest gave, as far as this host may see (src/lib/guest-gifts.ts).
    // A co-host who can only view has no details to open.
    addsGuests ? loadGuestGifts(event, registries.map((r) => r.id), viewer.id) : { byGuest: new Map(), info: null },
    savedPlan?.hidden ? null : loadEventPlan(event.id, savedPlan ?? NO_PLAN_YET, { hosts, guests: allGuests, signupSheet }),
  ]);

  return {
    event,
    isOwner,
    role,
    viewerId: viewer.id,
    replyToEmail: viewer.email,
    // The host never sees who drew whom, or the wishlists and addresses guests
    // were told only their Secret Santa sees.
    // Each person is a guest; household_id says who's a family (src/lib/households.ts).
    guests: allGuests.map((g) => {
      const host = showEmailTo(guestForHost(g), viewer.id, mutualIds);
      const canChange = changeable.has(g.id);
      return {
        ...(canChange ? host : guestForViewer(host)),
        can_change: canChange,
        follow: follows.get(g.id) ?? null,
        message: messagesByGuest.get(g.id) ?? null,
        rsvp_changes: rsvpChanges.get(g.id) ?? [],
        // For the guest's details, which open only for a guest they can change.
        other_events: canChange ? (histories.get(g.id) ?? []) : [],
        gifts: canChange ? (gifts.byGuest.get(g.id) ?? []) : [],
        // Whether Regibee has stopped emailing the guest's address (src/lib/email-bounces.ts).
        email_stopped: emailStopped(g, event),
      };
    }),
    // Kept apart from `guests`, so older app builds never see a request.
    requests: requests.map((r) => (managesGuests ? guestForHost(r) : guestForViewer(guestForHost(r)))),
    registries: registries.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      honoree: r.honoree,
      eventCanHide: r.eventCanHide,
      isRegistry: r.isRegistry,
      ownedBy: !r.ownerId ? null : r.ownerId === event.owner_id ? ("owner" as const) : hosts.some((h) => h.userId === r.ownerId) ? ("cohost" as const) : null,
    })),
    exchange,
    exchangeStatus: status,
    exclusions,
    hosts,
    // Only a host who can edit sees invitation links, which would let
    // anyone else co-host with more than their own role.
    invites: canEdit ? invites : [],
    // What a host adds guests from.
    copySources: addsGuests ? copySources : [],
    groups: addsGuests ? groups : [],
    listRequests,
    signupSheet: signupSheet
      ? {
          sheet: signupSheet.sheet,
          // Each sign-up says whether taking the guest off emails them.
          rows: signupRowsForHost(signupSheet, allGuests, claimsThatEmail(event, signupSheet, flagged, viewer.email)),
        }
      : null,
    signupsByGuest,
    plan,
    planHidden: savedPlan?.hidden ?? false,
    planStarted: savedPlan !== null,
    anythingPlanned: savedPlan !== null && isAnythingPlanned(planFromSaved(savedPlan.fields, savedPlan.rows)),
    guestGifts: gifts.info,
    mealTrain: hidesAddressUntilSignup(event.event_type),
    questions: storedQuestions(event.rsvp_questions),
    audienceCounts,
    audienceTotals,
    audienceStopped,
    tags: guestTags.tags,
    tagAudienceCounts,
    messages: messages.map((m) => ({
      ...m,
      sender_name: messageSender(m.sent_by),
      ...(m.audience === "guest" && { guest_name: (m.guest_id && guestNames.get(m.guest_id)) || null }),
    })),
    time: formatEventTime(event),
    typeLabel: eventTypeLabel(event.event_type),
    comments,
    album,
    sends: allSends.filter((s) => s.kind !== "message"),
    messageSends: allSends.filter((s) => s.kind === "message"),
    sendSetup: {
      context: sendContext,
      // Nobody has signed up from an invitation yet, so a meal train's address stays out.
      details: eventEmailDetails(withAddressFor(event, false), exchange, signupTitle),
      detailsBeforeRsvp: eventEmailDetails(
        eventForGuest(event, { rsvp_status: "pending" }),
        exchange,
        signupTitle,
      ),
      ...(hidesAddressUntilSignup(event.event_type) && {
        detailsAfterSignup: eventEmailDetails(event, exchange, signupTitle),
      }),
      hostName,
      automaticHostName,
      designUrl: designCardUrl(event),
      gifts: sendGifts(event, registries),
      colors: eventEmailColors(event),
      replyHosts: hosts.map((h) => ({ id: h.userId, name: h.name, isYou: h.userId === viewer.id })),
      autoReminderOn: autoReminder && formatShortEventDate(autoReminder),
    },
    linkable,
    followedPeople: (addsGuests ? followed : []).map((person) => ({
      publicId: person.public_id,
      name: displayName(person),
      photoUrl: person.photoUrl,
      mutual: person.mutual,
      onList: guestAccounts.has(person.id),
    })),
  };
}

/** The event's sign-up sheet as guests see it, for the invitation designer's preview and its list of sections. */
async function formSignup(event: EventDetails): Promise<InvitationSignup | null> {
  const sheet = await getSignupSheet(event.id);
  if (!sheet) return null;
  // A day counts as over only once yesterday in UTC is past it, as on the invitation.
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return signupForPreview(sheet, yesterday, hidesAddressUntilSignup(event.event_type));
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
      publicId: h.publicId,
      photoUrl: h.photoUrl ?? null,
    }));
  }
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("public_id, full_name, avatar_url")
    .eq("id", viewerId)
    .maybeSingle();
  if (!profile) return [];
  return [
    {
      userId: viewerId,
      name: displayName(profile),
      isOwner: true,
      isYou: true,
      path: profilePath(profile),
      publicId: profile.public_id,
      photoUrl: profilePhotoUrl(profile),
    },
  ];
}

/**
 * Who else a name on "Hosted by" can link to: the people `followed`, and
 * anyone the line links to already, whom another host may follow.
 */
async function formLinkable(
  event: EventDetails | null,
  hostIds: string[],
  followed: FollowedAccount[],
): Promise<LinkablePerson[]> {
  const people = followed.map(asLinkable);
  const known = new Set(people.map((p) => p.publicId));
  const others = linkedProfiles(readShownHosts(event?.hosts_shown)).filter((id) => !known.has(id));
  return [...people, ...(await linkableProfiles(hostIds, others))];
}

/**
 * The event form: the lists you could link, and for an existing event, its
 * details, linked lists and gift exchange. Null when you can't edit the event.
 */
export async function loadEventForm(eventId?: string | null): Promise<EventFormData | null> {
  const viewer = await getViewer();
  if (!viewer) return null;
  if (!eventId) {
    const [registries, hosts, followed] = await Promise.all([
      getManageableRegistries(viewer.id),
      formHosts(null, viewer.id),
      listFollowedAccounts(viewer.id),
    ]);
    return { registries, hosts, linkable: followed.map(asLinkable), event: null, linkedRegistries: [], exchange: null };
  }

  // The edit form is only for hosts who can change the event.
  const found = await getEventForEditor(eventId, viewer.id);
  if (!found) return null;
  const [registries, linked, exchange, signup, hosts, answered, followed] = await Promise.all([
    getManageableRegistries(viewer.id),
    getEventRegistries(found.event.id),
    getGiftExchange(found.event.id),
    formSignup(found.event),
    formHosts(found.event, viewer.id),
    getAnswerCounts(found.event.id),
    listFollowedAccounts(viewer.id),
  ]);
  return {
    hosts,
    linkable: await formLinkable(
      found.event,
      hosts.map((h) => h.userId),
      followed,
    ),
    registries,
    event: found.event,
    linkedRegistries: linked.map((r) => ({ id: r.id, title: r.title, honoree: r.honoree, eventCanHide: r.eventCanHide, isRegistry: r.isRegistry })),
    exchange,
    hasSignup: signup !== null,
    signup,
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
  const [registries, linked, exchange, signup, hosts, answered] = await Promise.all([
    getManageableRegistries(event.owner_id),
    getEventRegistries(event.id),
    getGiftExchange(event.id),
    formSignup(event),
    // As the owner sees it.
    formHosts(event, event.owner_id),
    getAnswerCounts(event.id),
  ]);
  return {
    hosts,
    // Only who the line links to already. Nothing can be changed here.
    linkable: await formLinkable(
      event,
      hosts.map((h) => h.userId),
      [],
    ),
    registries,
    event,
    linkedRegistries: linked.map((r) => ({ id: r.id, title: r.title, honoree: r.honoree, eventCanHide: r.eventCanHide, isRegistry: r.isRegistry })),
    exchange,
    hasSignup: signup !== null,
    signup,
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
  const [members, groupEvents, sharedLists] = await Promise.all([
    getGroupMembers(group.id),
    listGroupEvents(group.id),
    listGroupRegistries(group.id),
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
    // Each person, with their family (src/lib/households.ts).
    members: members.map((m) => ({
      ...showEmailTo({ id: m.id, name: m.name, email: m.email, profile_id: m.profile_id }, viewer.id, mutualIds),
      household_id: m.household_id ?? null,
      ...(m.is_kid ? { is_kid: true } : {}),
    })),
    events: groupEvents.filter((_, index) => hosted[index] !== null),
    sharedLists,
  };
}
