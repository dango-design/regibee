// What the event pages show, as src/lib/events-page.ts loads them for the
// website and the phone app. Only types, and only relative type imports of
// shareable files, so the app can share it through @shared/*.

import type { EventAlbum } from "./event-photos";
import type { EventDetails, EventGuest, EventType, ExchangeStatus, GiftExchange, RsvpStatus, RsvpSummary } from "./events";
import type { EventCardLook } from "./event-design";
import type { EventMessage, MessageAudience } from "./event-updates";
import type { InvitationComments } from "./event-guest-list";
import type { InvitationSignup } from "./invitation-page-types";
import type { GuestTag } from "./guest-tags";
import type { GuestGiftsInfo } from "./guest-gifts";
import type { GroupEvent, GroupSummary } from "./groups";
import type { LinkablePerson } from "./shown-hosts";
import type { PickableList } from "./list-look";
import type { RsvpQuestion } from "./rsvp-questions";
import type { HostSignupRow, SignupSheet } from "./signups";
import type { EventPlanPage } from "./event-planning";
import type { CoHostRole, EventHostRole } from "./event-host-roles";
import type { EmailColors } from "./email-font";
import type { EventEmailDetails, EventSendSummary, SendContext, SendGifts } from "./event-sends";

/** An event's card on the Events tab. */
export interface EventsTabCard extends EventCardLook {
  id: string;
  slug: string;
  title: string;
  eventType: EventType;
  eventDate: string | null;
  /** "6:00 PM PT", or null without a time. */
  time: string | null;
  imageUrl: string | null;
  summary: RsvpSummary;
  /** Someone else made it; the viewer co-hosts it. */
  coHost: boolean;
  /** The host cancelled it. Missing from older servers. */
  cancelled?: boolean;
}

/** Someone else's event on the Events tab, where the viewer is on the guest list. */
export interface EventsTabInvite extends EventCardLook {
  id: string;
  slug: string;
  title: string;
  eventType: EventType;
  eventDate: string | null;
  /** "6:00 PM PT", or null without a time. */
  time: string | null;
  imageUrl: string | null;
  /** The "Hosted by" line on the invitation, or null when the host left it empty. */
  hostedBy: string | null;
  /** The viewer's own reply. */
  rsvp: RsvpStatus;
  /** The viewer's guest link token. /e/<slug>?g=<token> opens the invitation with their RSVP. */
  guestToken: string;
  /** The host cancelled it. Missing from older servers. */
  cancelled?: boolean;
}

/** An emailed invitation to co-host that the viewer hasn't accepted yet. */
export interface EventsTabHostInvite {
  id: string;
  /** /host-invite/<token> is where the viewer accepts. */
  token: string;
  title: string;
  /** "Sat, Dec 5", or null without a date. */
  dateText: string | null;
  /** Who asked. */
  inviterName: string;
}

export interface EventsTabData {
  /** Events the viewer hosts or co-hosts, that aren't over. Soonest first, with no-date events last. */
  upcoming: EventsTabCard[];
  /** Events the viewer hosted or co-hosted. Most recent first. */
  past: EventsTabCard[];
  /** Other people's events the viewer is a guest at, that aren't over. Soonest first, with no-date events last. */
  invited: EventsTabInvite[];
  /** Other people's past events the viewer was a guest at. Most recent first. */
  invitedPast: EventsTabInvite[];
  /** "Celebrating you": other people's upcoming events that link the viewer's lists. */
  linked: { id: string; slug: string; title: string; dateText: string | null; registryTitles: string[] }[];
  /** Co-host invitations waiting for the viewer's answer. Missing from older servers. */
  hostInvites?: EventsTabHostInvite[];
  groups: GroupSummary[];
  /** YYYY-MM-DD where the viewer is (src/lib/viewer-today.ts). */
  today: string;
}

/** The owner and co-hosts, owner first (getEventHosts in src/lib/events-server.ts). */
export interface EventPageHost {
  userId: string;
  name: string;
  isOwner: boolean;
  /** "owner", or the co-host's role. Missing from older servers, where every co-host could edit. */
  role?: EventHostRole;
  /** The id in their profile's link. Missing from older servers. */
  publicId?: string;
}

/** A co-host invitation that hasn't expired. */
export interface EventPageHostInvite {
  id: string;
  email: string | null;
  token: string;
  expires_at: string;
  /** What they'll be able to do. Missing from older servers, where every co-host could edit. */
  role?: CoHostRole;
}

/** Someone the host asked to make a list for the event, who hasn't yet. `id` is new: older servers don't send it. */
export interface PendingListRequest {
  id: string;
  name: string;
  email: string;
}

/** Someone the host follows, to add to the guest list (inviteFollowedPeople). */
export interface InvitablePerson {
  publicId: string;
  name: string;
  /** Their profile photo's URL, or null. Missing from older servers. */
  photoUrl?: string | null;
  /** They follow the host back, so the host will see their email. */
  mutual: boolean;
  /** Already on this event's guest list. */
  onList: boolean;
}

export interface EventPageData {
  event: EventDetails & { remind_day_before?: boolean | null; rsvp_questions?: unknown };
  /** The viewer owns the event. Co-hosts who can edit can do almost everything else. */
  isOwner: boolean;
  /**
   * The viewer's part: "owner", or their role as a co-host
   * (src/lib/event-host-roles.ts). With "view", the page shows everything
   * read-only. With "add_guests", each guest's `can_change` says whether it's
   * one they added. Missing from older servers, where every co-host could edit.
   */
  role?: EventHostRole;
  viewerId: string;
  /** Where guests' replies to invitations go. */
  replyToEmail: string | null;
  /** Without who drew whom, or what guests told only their Secret Santa. */
  guests: EventGuest[];
  /**
   * Requests to join, waiting ('requested') or declined, oldest first. They
   * aren't in `guests`. Missing from older servers.
   */
  requests?: EventGuest[];
  registries: {
    id: string;
    slug: string;
    title: string;
    honoree: string | null;
    /** An event can hide its gifts (eventCanHide in src/lib/gifts.ts). Missing from older servers. */
    eventCanHide?: boolean;
    /** A registry, not a wishlist (isRegistry in src/lib/occasions.ts). Missing from older servers. */
    isRegistry?: boolean;
    /**
     * Whether the event's owner or a co-host owns the list, so a ready-made
     * plan knows they're who the party is for. Missing from older servers.
     */
    ownedBy?: "owner" | "cohost" | null;
  }[];
  exchange: GiftExchange | null;
  exchangeStatus: ExchangeStatus | null;
  exclusions: { guest_a: string; guest_b: string }[];
  hosts: EventPageHost[];
  invites: EventPageHostInvite[];
  /** Other events with guests, for "Copy guests from another event". */
  copySources: { id: string; title: string; guestCount: number }[];
  groups: GroupSummary[];
  /** People asked to make a list for the event who haven't yet. */
  listRequests: PendingListRequest[];
  signupSheet: { sheet: SignupSheet; rows: HostSignupRow[] } | null;
  /**
   * The hosts' plan (src/lib/event-planning.ts), or null while the Planning
   * tab is hidden. An event whose hosts haven't started one gets an empty
   * plan, so the tab shows. Only hosts ever get it. Missing from older servers.
   */
  plan?: EventPlanPage | null;
  /** A host hid the Planning tab. The plan is still saved. */
  planHidden?: boolean;
  /**
   * A host has started the plan, or shown or hidden the tab. Until then the
   * Overview offers a ready-made plan, for an event that has one. Missing from
   * older servers.
   */
  planStarted?: boolean;
  /**
   * Something is saved on the plan (isAnythingPlanned), also while the tab is
   * hidden and `plan` is null. Hiding the tab starts a plan, so planStarted
   * can't tell. Missing from older servers.
   */
  anythingPlanned?: boolean;
  /**
   * What the guests' details can say about gifts: whether some are hidden
   * from this host, and whether they see every list (src/lib/guest-gifts.ts).
   * Null when the host manages none of the event's lists, or can only view.
   * Missing from older servers.
   */
  guestGifts?: GuestGiftsInfo | null;
  /** What each guest signed up for, by guest id. */
  signupsByGuest?: Record<string, string[]>;
  /** A meal train hides the drop-off address until someone signs up. */
  mealTrain: boolean;
  questions: RsvpQuestion[];
  /** How many guests with an email each "Message guests" choice reaches. */
  audienceCounts: Record<MessageAudience, number>;
  /**
   * How many guests each audience holds, with an email address or not.
   * Missing from servers older than the app build.
   */
  audienceTotals?: Record<MessageAudience, number>;
  /**
   * How many guests in each audience have an address Regibee stopped emailing
   * after it bounced (src/lib/email-bounces.ts). They aren't in audienceCounts.
   * Missing from servers older than the app build.
   */
  audienceStopped?: Record<MessageAudience, number>;
  /**
   * The event's guest tags, by name (src/lib/guest-tags.ts). Each guest's
   * tag_ids point at them. Only hosts ever get these. Builds of the website
   * before tags send none.
   */
  tags?: GuestTag[];
  /** For each tag's id, how many guests with an email each audience reaches among those with the tag. */
  tagAudienceCounts?: Record<string, Record<MessageAudience, number>>;
  /** The newest messages to guests. */
  messages: EventMessage[];
  time: string | null;
  typeLabel: string;
  /** People the viewer follows, to add to the guest list. Builds before it had it get nothing. */
  followedPeople?: InvitablePerson[];
  /** Who a name on "Hosted by" can link to besides the hosts. Empty for a co-host who can only view, and missing from older servers. */
  linkable?: LinkablePerson[];
  /** The invitation's comment wall, for the host to read, post on and tidy. Null with comments off. */
  comments?: InvitationComments | null;
  /** The photo album, for the host to see, add to and tidy. Null when it's off. */
  album?: EventAlbum | null;
  /**
   * The invitations, save the dates and reminders hosts sent, newest first:
   * drafts, scheduled and sent (src/lib/event-sends.ts). Missing from older servers.
   */
  sends?: EventSendSummary[];
  /**
   * The messages hosts wrote in the composer, the same way. They're apart
   * from `sends`, since app builds from before them only know its three
   * kinds. Those builds see a message once it's sent, in `messages`. Missing
   * from older servers.
   */
  messageSends?: EventSendSummary[];
  /** What the composer needs to draw the email and offer its choices. Missing from older servers. */
  sendSetup?: SendSetup;
}

/** What the composer needs about the event (src/lib/event-sends.ts). */
export interface SendSetup {
  context: SendContext;
  /** What every email says about the event (eventEmailDetails in src/lib/email.ts). */
  details: EventEmailDetails;
  /** The same for a guest who hasn't replied, who may not see the full address. Missing from older servers. */
  detailsBeforeRsvp?: EventEmailDetails;
  /** The same for a guest who signed up on a meal train, who sees its address. Only a meal train has it. */
  detailsAfterSignup?: EventEmailDetails;
  /** The name the emails come from. */
  hostName: string;
  /**
   * The name the reminders Regibee sends by itself come from: the owner's when
   * the event names no host, whoever is looking. Missing from older servers.
   */
  automaticHostName?: string;
  /** The invitation's design as a picture (src/app/api/event-card). */
  designUrl: string;
  /** The event's gift lists and note. */
  gifts: SendGifts;
  /** The email's colors, from the event's design (src/lib/event-email-colors.ts). Missing from older servers. */
  colors?: EmailColors;
  /**
   * The day Regibee reminds guests who haven't replied, as "Wed, Mar 4".
   * Null when it won't, and missing from older servers.
   */
  autoReminderOn?: string | null;
  /** The event's hosts, owner first, to pick who gets guests' replies. Missing from older servers. */
  replyHosts?: { id: string; name: string; isYou: boolean }[];
}

/** A host of the event, who the "Hosted by" line can name with a link to their profile (src/lib/shown-hosts.ts). */
export interface EventFormHost {
  userId: string;
  /** Their profile name. */
  name: string;
  isOwner: boolean;
  /** The person using the form. */
  isYou: boolean;
  /** Their profile's path (/u/…), for the invitation's preview. */
  path: string;
  /** The id in that path. Missing from older servers. */
  publicId?: string;
  /** Their profile photo, for the list of profiles a name can link to. Missing from older servers. */
  photoUrl?: string | null;
}

export interface EventFormData {
  /**
   * The event's owner and co-hosts; for a new event, the viewer. Missing from
   * older servers, where "Hosted by" is only text.
   */
  hosts?: EventFormHost[];
  /**
   * Who else a name on "Hosted by" can link to: people the viewer follows,
   * and anyone already linked. Missing from older servers.
   */
  linkable?: LinkablePerson[];
  /** Lists the viewer owns or manages, to link. */
  registries: PickableList[];
  /** The event being edited, or null for a new one. */
  event: (EventDetails & { remind_day_before?: boolean | null; rsvp_questions?: unknown }) | null;
  linkedRegistries: { id: string; title: string; honoree: string | null; eventCanHide?: boolean; isRegistry?: boolean }[];
  exchange: GiftExchange | null;
  /** The event has a sign-up sheet, so the invitation's sections include it. Missing from older servers. */
  hasSignup?: boolean;
  /** That sheet as guests see it, for the invitation designer's preview. Null without one. Missing from older servers. */
  signup?: InvitationSignup | null;
  /** How many guests answered each RSVP question, by question id. Missing from older servers. */
  answerCounts?: Record<string, number>;
}

export interface PlanPickerData {
  /** The viewer's first name, for suggested titles. */
  myName: string;
  myLists: PickableList[];
}

/** Someone in a group, on its page. */
export interface GroupPageMember {
  id: string;
  name: string;
  email: string | null;
  email_hidden?: boolean;
  from_account?: boolean;
  /** Their family in the group (src/lib/households.ts), or null for someone on their own. */
  household_id?: string | null;
  is_kid?: boolean;
}

export interface GroupPageData {
  group: { id: string; name: string };
  /**
   * email is null and email_hidden is set for someone added from a follow
   * whom the owner doesn't follow both ways (src/lib/guest-emails.ts).
   */
  members: GroupPageMember[];
  events: GroupEvent[];
  sharedLists: { id: string; slug: string; title: string }[];
}
