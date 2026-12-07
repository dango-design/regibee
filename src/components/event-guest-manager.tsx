"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, ChevronDown, Copy, Download, Eye, ListChecks, Loader2, Mail, MessageSquareText, Pencil, Send, Tag, Trash2, UserPlus, Users, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/base/input/input";
import { QuantityField } from "@/components/base/input/quantity-field";
import { TextArea } from "@/components/base/textarea/textarea";
import { SelectField } from "@/components/base/select/select-field";
import { SegmentedControl } from "@/components/segmented-control";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { ReadOnly } from "@/components/read-only";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { TightSelect } from "@/components/ui/tight-select";
import { GuestTagChip, GuestTagPicker, GuestTagsField, ManageTagsDialog } from "@/components/guest-tags";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GuestRowsForm } from "@/components/guest-rows-form";
import { InviteFollowedDialog } from "@/components/invite-followed-dialog";
import { GuestFollowButton, type FollowActions } from "@/components/follow-button";
import {
  addEventGuests,
  combineGuests,
  copyGuestsFromEvent,
  inviteFollowedPeople,
  inviteGroupToEvent,
  addGuestsToGroup,
  removeEventGuest,
  saveGuestListAsGroup,
  sendEventInvites,
  sendEventReminders,
  setGuestRsvp,
  updateEventGuest,
} from "@/lib/actions/events";
import {
  guestPartyLimitNote,
  guestPartyLimitOptions,
  hostRsvpChoices,
  parseGuestList,
  RSVP_LABELS,
  summarizeRsvps,
  type EventGuest,
  type ParsedGuest,
  type RsvpStatus,
} from "@/lib/events";
import { partyLimitFor } from "@/lib/event-rsvp-rules";
import {
  extraSpots,
  goingMembers,
  householdLimit,
  householdLimitOptions,
  initialGoing,
  isHousehold,
  membersLine,
  planCombine,
  storedMembers,
} from "@/lib/households";
import { MAX_PARTY_SIZE_LIMIT } from "@/lib/party-limits";
import {
  HouseholdMembersEditor,
  draftFromMember,
  memberDraft,
  membersToSend,
  type MemberDraft,
} from "@/components/household-members-editor";
import { hostMembers, memberEmailsCell, moreEmailsLabel } from "@/lib/family-emails";
import { HouseholdPicker } from "@/components/household-picker";
import { canEmail, emailLabel } from "@/lib/guest-emails";
import { RSVP_STATUS_STYLES } from "@/lib/rsvp-status-styles";
import { STOPPED_LABEL, bounceNote, stoppedNotice } from "@/lib/email-bounces";
import type { InvitablePerson } from "@/lib/events-page-types";
import { initialsFor } from "@/lib/initials";
import { memberCountLabel, type GroupSummary } from "@/lib/groups";
import { partyEmailCount, partyEmailsLine, partyLine, partyNames, storedParty } from "@/lib/rsvp-party";
import {
  answerLabel,
  answerLines,
  choiceCounts,
  choiceSummary,
  storedAnswers,
  unansweredText,
  type RsvpQuestion,
} from "@/lib/rsvp-questions";
import { cx } from "@/lib/utils/cx";
import { formatPhone, smsLink, smsPlatform, textInviteMessage, textQueue } from "@/lib/text-invites";
import { TextInvitesDialog, type TextableGuest } from "@/components/text-invites-dialog";
import { JoinRequests, type JoinRequestActions } from "@/components/join-requests";
import { EmailChangeRequests, type EmailChangeActions } from "@/components/email-change-requests";
import { markTextInvited } from "@/lib/actions/events";
import { sendEventMessage } from "@/lib/actions/event-messages";
import { MessageGuestsDialog, type SendMessageAction } from "@/components/guest-messages";
import {
  DEFAULT_REMINDER_NOTE,
  MAX_REMINDER_NOTE_LENGTH,
  remindableGuests,
  unremindableGuests,
} from "@/lib/event-updates";
import { EMAIL_OPEN_HINT, SEEN_LABELS, SEEN_STATES, guestTimeline, seenCounts as countSeen, seenState, type SeenState } from "@/lib/guest-opens";
import { deleteGuestTag, renameGuestTag, tagGuests, untagGuests } from "@/lib/actions/guest-tags";
import { setGuestInviteMethod } from "@/lib/actions/event-sends";
import { EventSendComposer, type ComposerStart, type SendActions } from "@/components/event-send-composer";
import { INVITE_METHODS, guestSendState, readInviteMethod, type EventSendSummary, type SendContent, type SendKind } from "@/lib/event-sends";
import type { SendSetup } from "@/lib/events-page-types";
import {
  ALL_TAGS,
  guestsWithTag,
  liveTagFilter,
  tagFilterOptions,
  tagsCsvCell,
  tagsOf,
  tagsOnGuests,
  type GuestTag,
  type TagFilter,
} from "@/lib/guest-tags";

type ActionResult = { error: string | null };

export interface GuestManagerActions {
  addGuests: (eventId: string, guests: ParsedGuest[]) => Promise<ActionResult & { added?: number; alreadyListed?: number }>;
  sendInvites: (eventId: string, guestIds?: string[]) => Promise<ActionResult & { sent?: number }>;
  /** Reminds invited guests who haven't replied, with the host's note. */
  sendReminders: (eventId: string, input?: { note?: string | null }) => Promise<ActionResult & { sent?: number }>;
  /** Emails one guest, from their row (sendEventMessage with a guestId). */
  sendMessage: SendMessageAction;
  /** For a family, `goingIds` are its people going (src/lib/households.ts). */
  setRsvp: (
    eventId: string,
    guestId: string,
    status: RsvpStatus,
    partySize: number,
    goingIds?: string[] | null,
  ) => Promise<ActionResult>;
  updateGuest: (
    eventId: string,
    guestId: string,
    changes: {
      name: string;
      email: string | null;
      phone?: string | null;
      maxPartySize?: number | null;
      /**
       * The people on a family's invitation, each with their own email or null
       * (src/lib/family-emails.ts). Null makes it one guest again.
       */
      members?: { id?: string; name: string; kid?: boolean; email?: string | null }[] | null;
    },
  ) => Promise<ActionResult>;
  /** Makes one family invitation out of guests the host picked (planCombine). */
  combineGuests: (eventId: string, guestIds: string[]) => Promise<ActionResult & { guestId?: string }>;
  /** The host texted the guest their link from their own phone, so they count as invited. */
  markTexted: (eventId: string, guestId: string) => Promise<ActionResult>;
  /** The host invites the guest in person or by mail, so sends skip them, or null for email or text (src/lib/event-sends.ts). */
  setInviteMethod: (eventId: string, guestId: string, method: string | null) => Promise<ActionResult>;
  removeGuest: (eventId: string, guestId: string) => Promise<ActionResult>;
  copyGuests: (
    eventId: string,
    sourceEventId: string,
  ) => Promise<ActionResult & { added?: number; alreadyListed?: number }>;
  inviteGroup: (eventId: string, groupId: string) => Promise<ActionResult & { added?: number; alreadyListed?: number }>;
  inviteFollowed: (
    eventId: string,
    publicIds: string[],
  ) => Promise<ActionResult & { added?: number; alreadyListed?: number }>;
  /**
   * "Add to a group": the chosen guests go in one of the host's groups, or a
   * new one named `newGroupName` when `groupId` is null.
   */
  addToGroup: (
    eventId: string,
    guestIds: string[],
    groupId: string | null,
    newGroupName?: string | null,
  ) => Promise<ActionResult & { groupId?: string; added?: number; alreadyListed?: number }>;
  /** With a tag, only the guests who have it go in the group. */
  saveAsGroup: (eventId: string, name: string, tagId?: string | null) => Promise<ActionResult & { groupId?: string }>;
  /** Puts a tag on guests, making it when it's new (src/lib/guest-tags.ts). */
  tagGuests: (eventId: string, guestIds: string[], name: string) => Promise<ActionResult & { tag?: GuestTag }>;
  untagGuests: (eventId: string, guestIds: string[], tagId: string) => Promise<ActionResult>;
  renameTag: (eventId: string, tagId: string, name: string) => Promise<ActionResult>;
  deleteTag: (eventId: string, tagId: string) => Promise<ActionResult>;
}

const DEFAULT_ACTIONS: GuestManagerActions = {
  addGuests: addEventGuests,
  sendInvites: sendEventInvites,
  sendReminders: sendEventReminders,
  sendMessage: sendEventMessage,
  setRsvp: setGuestRsvp,
  updateGuest: updateEventGuest,
  combineGuests,
  markTexted: markTextInvited,
  setInviteMethod: setGuestInviteMethod,
  removeGuest: removeEventGuest,
  copyGuests: copyGuestsFromEvent,
  inviteGroup: inviteGroupToEvent,
  inviteFollowed: inviteFollowedPeople,
  addToGroup: addGuestsToGroup,
  saveAsGroup: saveGuestListAsGroup,
  tagGuests,
  untagGuests,
  renameTag: renameGuestTag,
  deleteTag: deleteGuestTag,
};

export interface EventGuestManagerProps {
  eventId: string;
  eventSlug: string;
  guests: EventGuest[];
  /** Requests to join, waiting or declined, shown above the list (JoinRequests). */
  requests?: EventGuest[];
  /** Stand-ins for approving and declining requests, for stories and the demo. */
  requestActions?: Partial<JoinRequestActions>;
  /** Stand-ins for answering guests' new emails, for stories and the demo. */
  emailChangeActions?: Partial<EmailChangeActions>;
  maxPartySize: number;
  /** Where guests' replies to the email go: the signed-in host's address. */
  replyToEmail: string | null;
  /** The site's address, for copying RSVP links. Stories pass one. */
  origin?: string;
  /** Put in front of the RSVP links' path. The demo passes "/demo". */
  basePath?: string;
  actions?: Partial<GuestManagerActions>;
  /** The RSVP asks how many kids are coming. */
  askKids?: boolean;
  /** Whether the event has a gift exchange, to show who's in it. */
  hasExchange?: boolean;
  /** The exchange is everyone gives everyone: show who added a wishlist. */
  everyoneGives?: boolean;
  /** Other events the host can copy guests from. */
  copySources?: { id: string; title: string; guestCount: number }[];
  /** The host's groups, to invite all at once (src/lib/groups.ts). */
  groups?: GroupSummary[];
  /** People the host follows, to invite without typing their email. */
  followedPeople?: InvitablePerson[];
  /** The name "Save as a group" suggests: the event's title. */
  eventTitle?: string;
  /**
   * What each guest signed up for on the sign-up sheet, by guest id, as
   * "Side (Mac and cheese)". Undefined when the event has no sheet.
   */
  signups?: Record<string, string[]>;
  /** The event's RSVP questions, to show each guest's answers. */
  questions?: RsvpQuestion[];
  /** Stand-ins for the follow server actions, for stories and the demo. */
  followActions?: FollowActions;
  /** The event's limit on how many come, or null for none. */
  capacity?: number | null;
  /** Spots left under the limit, or null with no limit. */
  spotsLeft?: number | null;
  /** "Hosted by" on the invitation, for the text a host sends a guest. */
  hostedBy?: string | null;
  /** The event's guest tags. Each guest's tag_ids point at them. Only hosts see them. */
  tags?: GuestTag[];
  /**
   * For a co-host who can only view (src/lib/event-host-roles.ts): the
   * counts, filters, guests and their answers, and the CSV, with nothing to
   * add, send, text or edit.
   */
  readOnly?: boolean;
  /**
   * The support team's copy (with `readOnly`): each guest's row opens their
   * details to look at, with nothing in them that can be changed, and the
   * row has no follow button, since it would follow from the support account.
   * See "Support view" in CLAUDE.md.
   */
  inspect?: boolean;
  /**
   * What the composer needs (src/lib/event-sends.ts). With it, sending opens
   * the composer for the guests picked. Without it, as in the demo, Send
   * invitations and Remind send at once.
   */
  sendSetup?: SendSetup;
  /** The event's sends, so a new one starts from the latest of its kind. */
  sends?: EventSendSummary[];
  /** Stand-ins for the composer's server actions, for stories. */
  sendActions?: Partial<SendActions>;
}

/** The latest content the host sent of each kind, to start the next one from. */
function latestContent(sends: EventSendSummary[]): Partial<Record<SendKind, SendContent>> {
  const latest: Partial<Record<SendKind, SendContent>> = {};
  for (const send of sends) {
    if (send.status === "sent" && !send.automatic && !latest[send.kind]) latest[send.kind] = send.content;
  }
  return latest;
}

type Filter = "all" | RsvpStatus;


function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// The further a guest got, the stronger the pill. A bounce needs the host to
// fix the address, so it stands out.
const SEEN_STYLES: Record<SeenState, string> = {
  opened: "bg-secondary text-secondary",
  email_opened: "bg-secondary text-tertiary",
  delivered: "text-tertiary ring-1 ring-inset ring-secondary",
  not_opened: "text-tertiary ring-1 ring-inset ring-secondary",
  bounced: "bg-error-primary text-error-primary",
};

/**
 * Everything that has happened with the guest's invitation, in one line:
 * "Invited Dec 1 · Delivered Dec 1 · Opened email Dec 2 · Viewed invite Dec 2".
 */
/** What the guest was sent: "Not sent yet", "Save the date sent Oct 15", "Invited Nov 15, reminded Dec 1" or "Invited in person". */
function sentLine(guest: EventGuest): string {
  const state = guestSendState(guest);
  const at = state.at ? ` ${formatShortDate(state.at)}` : "";
  const reminded = guest.invited_at && guest.reminded_at ? `, reminded ${formatShortDate(guest.reminded_at)}` : "";
  return `${state.label}${at}${reminded}`;
}

function guestSteps(guest: EventGuest): string {
  const steps = guestTimeline(guest).map((step) => `${step.label} ${formatShortDate(step.at)}`);
  if (steps.length === 0) return guest.invited_at ? "No reply yet" : "Not invited yet";
  return guest.rsvp_status === "pending" ? `${steps.join(" · ")} · No reply yet` : steps.join(" · ");
}

/** The pill's tooltip: every step so far with its date, and the open hint where it applies. */
function seenTitle(guest: EventGuest, state: SeenState): string | undefined {
  const steps = guestTimeline(guest).map((step) => `${step.label} ${formatShortDate(step.at)}`);
  if (guest.first_opened_at && guest.last_opened_at && formatShortDate(guest.last_opened_at) !== formatShortDate(guest.first_opened_at)) {
    steps.push(`Last viewed ${formatShortDate(guest.last_opened_at)}`);
  }
  if (state === "email_opened") steps.push(EMAIL_OPEN_HINT);
  if (state === "bounced") steps.push(bounceNote(guest) ?? "Check the email address, then send it again.");
  return steps.length > 0 ? steps.join("\n") : undefined;
}

function Stat({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <Card className="py-0">
      <CardContent className="p-4">
        <p className="text-sm text-tertiary">{label}</p>
        <p className="text-2xl font-bold">{value}</p>
        {detail && <p className="text-xs text-tertiary">{detail}</p>}
      </CardContent>
    </Card>
  );
}

/** The people a guest brings, for the CSV: "Sam Ortiz; Leo (kid); Guest 4". */
function partyCell(party: ReturnType<typeof storedParty>): string {
  return party
    .map((p, i) => `${p.name.trim() || `Guest ${i + 2}`}${p.email ? ` <${p.email}>` : ""}${p.kid ? " (kid)" : ""}`)
    .join("; ");
}

function csvCell(value: string | number | null) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(
  guests: EventGuest[],
  {
    askKids = false,
    hasExchange = false,
    signups,
    questions = [],
    tags = [],
  }: {
    askKids?: boolean;
    hasExchange?: boolean;
    signups?: Record<string, string[]>;
    questions?: RsvpQuestion[];
    tags?: GuestTag[];
  } = {},
) {
  const coming = (g: EventGuest) => g.rsvp_status === "yes" || g.rsvp_status === "maybe";
  // Families' people, when there are any (src/lib/households.ts), and their
  // own addresses (src/lib/family-emails.ts).
  const families = guests.some((g) => isHousehold(storedMembers(g.members)));
  const memberEmails = guests.some((g) => memberEmailsCell(hostMembers(g.members)));
  // The people guests bring, by name (src/lib/rsvp-party.ts).
  const parties = guests.some((g) => coming(g) && storedParty(g.party).length > 0);
  const rows = [
    [
      "Name",
      ...(families ? ["People on the invitation"] : []),
      "Email",
      ...(memberEmails ? ["Their own emails"] : []),
      "RSVP",
      "People",
      ...(askKids ? ["Kids"] : []),
      ...(parties ? ["Bringing"] : []),
      ...(hasExchange ? ["Gift exchange"] : []),
      ...(signups ? ["Signed up for"] : []),
      ...(tags.length > 0 ? ["Tags"] : []),
      ...questions.map((q) => q.label),
      "Note",
      "Invited",
      "Delivered",
      "Email bounced",
      "Opened email",
      "Viewed invite",
      "Last viewed",
    ],
    ...guests.map((g) => [
      g.name,
      ...(families ? [membersLine(storedMembers(g.members), g.rsvp_status).replace(/ · /g, "; ")] : []),
      g.email ?? (g.email_hidden ? "Private" : null),
      ...(memberEmails ? [memberEmailsCell(hostMembers(g.members))] : []),
      RSVP_LABELS[g.rsvp_status],
      coming(g) ? g.party_size : "",
      ...(askKids ? [coming(g) ? g.kids_count : ""] : []),
      ...(parties ? [coming(g) ? partyCell(storedParty(g.party)) : ""] : []),
      ...(hasExchange ? [g.in_exchange ? "In" : ""] : []),
      ...(signups ? [(signups[g.id] ?? []).join("; ")] : []),
      ...(tags.length > 0 ? [tagsCsvCell(g, tags)] : []),
      ...questions.map((q) => {
        const answer = storedAnswers(g.answers)[q.id];
        return Array.isArray(answer) ? answer.filter(Boolean).join("; ") : (answer ?? "");
      }),
      g.rsvp_note,
      ...[g.invited_at, g.email_delivered_at, g.email_bounced_at, g.email_opened_at, g.first_opened_at, g.last_opened_at].map(
        (at) => (at ? new Date(at).toISOString().slice(0, 10) : ""),
      ),
    ]),
  ];
  const blob = new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "guest-list.csv";
  link.click();
  URL.revokeObjectURL(url);
}

/** The host's guest list: RSVP counts, adding guests, sending invitations and reminders. */
export function EventGuestManager({
  eventId,
  eventSlug,
  guests,
  requests = [],
  requestActions,
  emailChangeActions,
  maxPartySize,
  replyToEmail,
  origin,
  basePath = "",
  actions: actionOverrides,
  askKids = false,
  hasExchange = false,
  everyoneGives = false,
  copySources = [],
  groups = [],
  followedPeople = [],
  eventTitle = "",
  signups,
  questions = [],
  followActions,
  capacity = null,
  spotsLeft = null,
  hostedBy = null,
  tags = [],
  readOnly = false,
  inspect = false,
  sendSetup,
  sends = [],
  sendActions,
}: EventGuestManagerProps) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...actionOverrides };
  const [filter, setFilter] = useState<Filter>("all");
  // Guest tags (src/lib/guest-tags.ts): the tag filter, and choosing several
  // guests to tag at once.
  const [chosenTag, setTagFilter] = useState<TagFilter>(ALL_TAGS);
  const tagFilter = liveTagFilter(tags, chosenTag);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [tagging, setTagging] = useState(false);
  const [managingTags, setManagingTags] = useState(false);
  const [combining, setCombining] = useState(false);
  const [addingToGroup, setAddingToGroup] = useState(false);
  // The status counts follow the tag filter, so "Family" shows how many of them are going.
  const tagged = guestsWithTag(guests, tagFilter);
  const summary = summarizeRsvps(tagged);
  const allSummary = summarizeRsvps(guests);
  // Under "No reply": how far each guest got with the invitation (src/lib/guest-opens.ts).
  const [seen, setSeen] = useState<"all" | SeenState>("all");
  const [reminding, setReminding] = useState(false);
  const [messaging, setMessaging] = useState<{ id: string; name: string } | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [confirming, setConfirming] = useState<"invite" | null>(null);
  const [sending, setSending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);
  const [pickingFollowed, setPickingFollowed] = useState(false);
  // Whether the list was empty when the page opened (see addFirst below).
  const [startedEmpty] = useState(guests.length === 0);
  // Open from the start on a new event, so it stays open as guests are added.
  const [addOpen, setAddOpen] = useState(startedEmpty);
  const [copyOpen, setCopyOpen] = useState(false);
  // The guests "Text invitations" walks through, taken when it opened.
  const [texting, setTexting] = useState<TextableGuest[] | null>(null);
  // The composer, with the guests it opened for (src/lib/event-sends.ts).
  const [composing, setComposing] = useState<ComposerStart | null>(null);

  const now = Date.now();
  // Matches sendEventInvites: guests who already replied, including people
  // who added themselves from the event link, don't need the invitation. A
  // guest whose email is private still gets it (src/lib/guest-emails.ts).
  // Addresses that bounced twice in a row aren't emailed (src/lib/email-bounces.ts).
  const emailable = (g: EventGuest) => canEmail(g) && !g.email_stopped;
  const uninvited = guests.filter((g) => emailable(g) && !g.invited_at && g.rsvp_status === "pending");
  // Matches sendEventReminders (src/lib/event-updates.ts).
  const remindable = remindableGuests(guests, now, emailable);
  const remindStopped = remindableGuests(guests, now, canEmail).length - remindable.length;
  const unremindable = unremindableGuests(guests, canEmail).length;
  const withoutEmail = guests.filter((g) => !canEmail(g)).length;
  const textable = textQueue(guests);
  // Everyone not sent the invitation yet, by email or by text.
  const notSent = guests.filter((g) => !g.invited_at && g.rsvp_status === "pending" && (canEmail(g) || g.phone)).length;
  const shown = (filter === "all" ? tagged : tagged.filter((g) => g.rsvp_status === filter)).filter(
    (g) => filter !== "pending" || seen === "all" || seenState(g) === seen,
  );
  // How far each guest got, among the guests the tag filter shows.
  const seenCounts = countSeen(tagged);
  const seenTotal = SEEN_STATES.reduce((sum, state) => sum + seenCounts[state], 0);
  const selectedGuests = guests.filter((g) => selected.has(g.id));
  const filteringTag = tagFilter === ALL_TAGS || tagFilter === "none" ? null : (tags.find((t) => t.id === tagFilter) ?? null);
  const editingGuest = guests.find((g) => g.id === editingId) ?? null;

  const pastePreview = useMemo(() => parseGuestList(pasted), [pasted]);

  const linkFor = (guest: EventGuest) =>
    `${origin ?? (typeof window !== "undefined" ? window.location.origin : "")}${basePath}/e/${eventSlug}?g=${encodeURIComponent(guest.token)}`;

  const add = async (list: ParsedGuest[]) => {
    setAdding(true);
    setAddError("");
    const result = await actions.addGuests(eventId, list);
    setAdding(false);
    if (result.error) {
      setAddError(result.error);
      return false;
    }
    const added = result.added ?? list.length;
    const skipped = result.alreadyListed ?? 0;
    toast.success(
      `${added === 1 ? "Added 1 guest" : `Added ${added} guests`}${skipped ? `. ${skipped} already on the list.` : ""}`,
    );
    router.refresh();
    return true;
  };

  const handleAddPasted = async () => {
    if (pastePreview.guests.length === 0) {
      setAddError("Paste one guest per line, like: Glinda Upland, glinda@example.com");
      return;
    }
    if (await add(pastePreview.guests)) {
      setPasted("");
      setPasting(false);
    }
  };

  const sendInvites = async () => {
    setSending(true);
    const result = await actions.sendInvites(eventId);
    setSending(false);
    setConfirming(null);
    if (result.error) {
      toast.error(result.error);
    } else {
      const sent = result.sent ?? 0;
      toast.success(`Sent ${sent === 1 ? "1 invitation" : `${sent} invitations`}`);
    }
    router.refresh();
  };

  const copyFrom = async (sourceEventId: string) => {
    if (!sourceEventId) return;
    setAdding(true);
    setAddError("");
    const result = await actions.copyGuests(eventId, sourceEventId);
    setAdding(false);
    if (result.error) {
      setAddError(result.error);
      return;
    }
    const added = result.added ?? 0;
    const skipped = result.alreadyListed ?? 0;
    toast.success(
      `${added === 1 ? "Added 1 guest" : `Added ${added} guests`}${skipped ? `. ${skipped} already on the list.` : ""}`,
    );
    router.refresh();
  };

  const inviteFollowed = async (publicIds: string[]) => {
    setAddError("");
    const result = await actions.inviteFollowed(eventId, publicIds);
    if (result.error) {
      toast.error(result.error);
      return false;
    }
    const added = result.added ?? 0;
    const skipped = result.alreadyListed ?? 0;
    toast.success(
      `${added === 1 ? "Added 1 guest" : `Added ${added} guests`}${skipped ? `. ${skipped} already on the list.` : ""}`,
    );
    router.refresh();
    return true;
  };

  const inviteGroup = async (groupId: string) => {
    if (!groupId) return;
    setAdding(true);
    setAddError("");
    const result = await actions.inviteGroup(eventId, groupId);
    setAdding(false);
    if (result.error) {
      setAddError(result.error);
      return;
    }
    const added = result.added ?? 0;
    const skipped = result.alreadyListed ?? 0;
    toast.success(
      `${added === 1 ? "Added 1 guest" : `Added ${added} guests`}${skipped ? `. ${skipped} already on the list.` : ""}`,
    );
    router.refresh();
  };

  const tallies = choiceCounts(
    questions,
    guests.map((g) => ({ rsvp_status: g.rsvp_status, answers: storedAnswers(g.answers), party_size: g.party_size })),
  );
  const kidsComing = guests
    .filter((g) => g.rsvp_status === "yes")
    .reduce((sum, g) => sum + (g.kids_count ?? 0), 0);

  const confirmCount = uninvited.length;

  // Adding guests is the first thing to do on a new event, so with nobody on
  // the list the form is open above it. Once there are guests, it sits below
  // the list, closed. Where it sits is fixed when the page opens, so the form
  // doesn't jump away after the first guests are added.
  const addFirst = startedEmpty || guests.length === 0;
  const addShown = addOpen || guests.length === 0;
  // Copying a whole guest list helps on a new event. Later it's tucked behind a link.
  const copyShown = startedEmpty || copyOpen;

  const addSection = (
    <section aria-labelledby="add-guests-heading" className="rounded-xl border border-secondary">
      <div className={cx("flex items-center justify-between gap-2 pr-4", addFirst && "pt-4 pl-4")}>
        {addFirst ? (
          <h2 id="add-guests-heading" className="font-semibold text-primary">
            Add guests
          </h2>
        ) : (
          <h2 id="add-guests-heading">
            <button
              type="button"
              aria-expanded={addShown}
              aria-controls="add-guests-form"
              onClick={() => {
                setAddOpen(!addOpen);
                setAddError("");
              }}
              className="flex cursor-pointer items-center gap-2 rounded-xl p-4 text-left font-semibold text-primary outline-none hover:text-brand-tertiary focus-visible:ring-2 focus-visible:ring-brand-solid"
            >
              <UserPlus aria-hidden="true" className="size-4 text-brand-tertiary" />
              Add guests
              <ChevronDown
                aria-hidden="true"
                className={cx("size-4 text-tertiary transition-transform", addShown && "rotate-180")}
              />
            </button>
          </h2>
        )}
        {addShown && (
          <button
            type="button"
            onClick={() => {
              setPasting(!pasting);
              setAddError("");
            }}
            className="cursor-pointer text-sm font-medium text-brand-tertiary hover:underline max-sm:-my-3 max-sm:min-h-11"
          >
            {pasting ? "Type them in" : "Paste a list"}
          </button>
        )}
      </div>
      {addShown && (
        <div id="add-guests-form" className={cx("px-4 pb-4", !addFirst && "-mt-3")}>
          {pasting && (
            <div className="mt-3 flex flex-col gap-3">
              <TextArea
                aria-label="Guest list"
                value={pasted}
                onChange={setPasted}
                rows={6}
                autoCorrect="off"
                spellCheck="false"
                placeholder={"Glinda Upland, glinda@example.com\nElphaba Thropp <elphie@example.com>\nNessa Thropp"}
                hint="One guest per line: name and email."
              />
              {pasted.trim() && (
                <p className="text-sm text-tertiary">
                  {pastePreview.guests.length === 1 ? "1 guest" : `${pastePreview.guests.length} guests`} ready to add
                  {pastePreview.skipped.length > 0 &&
                    `. ${pastePreview.skipped.length === 1 ? "1 line" : `${pastePreview.skipped.length} lines`} couldn't be read: ${pastePreview.skipped.slice(0, 3).join("; ")}`}
                </p>
              )}
              <div>
                <Button onClick={handleAddPasted} disabled={adding}>
                  <span className="inline-flex items-center gap-1.5">
                    {adding ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
                    Add guests
                  </span>
                </Button>
              </div>
            </div>
          )}
          {/* Hidden rather than gone while pasting, so the rows typed stay. */}
          <div hidden={pasting}>
            <GuestRowsForm adding={adding} onAdd={add} onInvalid={setAddError} autoFocus={!addFirst} />
          </div>
          {(followedPeople.length > 0 || groups.length > 0) && (
            <div className="mt-4 flex flex-col gap-3 border-t border-secondary pt-4 sm:flex-row sm:items-center">
              {followedPeople.length > 0 && (
                <Button variant="outline" onClick={() => setPickingFollowed(true)} disabled={adding} className="shrink-0">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="size-4" />
                    Invite people you follow
                  </span>
                </Button>
              )}
              {groups.length > 0 && (
                <SelectField
                  aria-label="Invite a group"
                  value=""
                  disabled={adding}
                  onChange={inviteGroup}
                  placeholder="Invite a group…"
                  className="sm:flex-1"
                  options={groups.map((group) => ({
                    value: group.id,
                    label: `${group.name} (${memberCountLabel(group.memberCount)})`,
                  }))}
                />
              )}
            </div>
          )}
          {copySources.length > 0 &&
            (copyShown ? (
              <div className="mt-4 border-t border-secondary pt-4">
                <SelectField
                  aria-label="Copy guests from another event"
                  value=""
                  disabled={adding}
                  onChange={copyFrom}
                  placeholder="Copy guests from another event…"
                  options={copySources.map((source) => ({
                    value: source.id,
                    label: `${source.title} (${source.guestCount === 1 ? "1 guest" : `${source.guestCount} guests`})`,
                  }))}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setCopyOpen(true)}
                className="mt-3 cursor-pointer text-sm font-medium text-tertiary hover:text-primary hover:underline max-sm:min-h-11"
              >
                Copy guests from another event
              </button>
            ))}
          {addError && (
            <p role="alert" className="mt-2 text-sm text-error-primary">
              {addError}
            </p>
          )}
        </div>
      )}
    </section>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label={capacity ? `Going, of ${capacity}` : "Going"}
          value={allSummary.attending}
          detail={[
            `${allSummary.yes === 1 ? "1 RSVP" : `${allSummary.yes} RSVPs`}${
              askKids && kidsComing > 0 ? `, ${kidsComing} ${kidsComing === 1 ? "kid" : "kids"}` : ""
            }`,
            spotsLeft === 0 ? "Full" : null,
            allSummary.waitlist > 0 ? `${allSummary.waitlist} waiting` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Stat
          label="Maybe"
          value={allSummary.maybeHeadcount}
          detail={allSummary.maybe === 1 ? "1 RSVP" : `${allSummary.maybe} RSVPs`}
        />
        <Stat label="Can't go" value={allSummary.no} />
        <Stat
          label="No reply"
          value={allSummary.pending}
          detail={`${allSummary.invited} of ${allSummary.guests} invited`}
        />
      </div>

      {tallies.map((tally) => (
        <div key={tally.question.id} className="rounded-xl border border-secondary p-4 text-sm">
          <p className="font-medium text-primary">{tally.question.label}, for everyone going</p>
          <p className="mt-1 text-secondary">
            {choiceSummary(tally)}
            {unansweredText(tally) && <span className="text-tertiary"> · {unansweredText(tally)}</span>}
          </p>
        </div>
      ))}

      {/* Sending */}
      {!readOnly && (notSent > 0 || remindable.length > 0) && (
        <div className="rounded-2xl bg-brand-primary p-4">
          {confirming ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-primary">
                  {`Email the invitation to ${confirmCount === 1 ? "1 guest" : `${confirmCount} guests`} now?`}
                </p>
                {replyToEmail && <p className="text-sm text-tertiary">Replies go to {replyToEmail}.</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                <Button onClick={sendInvites} disabled={sending}>
                  <span className="inline-flex items-center gap-1.5">
                    {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    {sending ? "Sending…" : "Send"}
                  </span>
                </Button>
                <Button variant="outline" onClick={() => setConfirming(null)} disabled={sending}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary">
                  <Mail aria-hidden="true" className="size-4.5 text-brand-tertiary" />
                </span>
                <div>
                  <p className="font-medium text-primary">
                    {notSent > 0
                      ? `${notSent === 1 ? "1 guest hasn't" : `${notSent} guests haven't`} been sent the invitation`
                      : `${remindable.length === 1 ? "1 guest hasn't" : `${remindable.length} guests haven't`} replied yet`}
                  </p>
                  {notSent === 0 && (
                    <p className="text-sm text-tertiary">Each guest gets at most one a day.</p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {uninvited.length > 0 && (
                  <Button
                    onClick={() =>
                      sendSetup
                        ? // Stopped addresses go in too, so the composer says why they're skipped.
                          setComposing({
                            kind: "invitation",
                            guestIds: guests
                              .filter((g) => canEmail(g) && !g.invited_at && g.rsvp_status === "pending")
                              .map((g) => g.id),
                          })
                        : setConfirming("invite")
                    }
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Send className="size-4" />
                      Send invitations
                    </span>
                  </Button>
                )}
                {textable.length > 0 && (
                  <Button
                    variant={uninvited.length > 0 ? "outline" : "default"}
                    onClick={() =>
                      setTexting(textable.map((g) => ({ id: g.id, name: g.name, phone: g.phone as string })))
                    }
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquareText className="size-4" />
                      Text {textable.length}
                    </span>
                  </Button>
                )}
                {remindable.length > 0 && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      sendSetup
                        ? setComposing({ kind: "reminder", guestIds: remindableGuests(guests, now, canEmail).map((g) => g.id) })
                        : setReminding(true)
                    }
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Bell className="size-4" />
                      Remind {remindable.length}
                    </span>
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {!readOnly && addFirst && addSection}

      <JoinRequests
        eventId={eventId}
        requests={requests}
        maxPartySize={maxPartySize}
        askKids={askKids}
        questions={questions}
        actions={requestActions}
        readOnly={readOnly}
      />

      <EmailChangeRequests eventId={eventId} guests={guests} actions={emailChangeActions} readOnly={readOnly} />

      {/* The list */}
      <section aria-labelledby="guest-list-heading">
        {/* The heading keeps its line, even on a phone: Select is the one
            button beside it, and the rest are in the "…" menu, as in the app. */}
        <div className="flex items-center gap-2">
          <h2 id="guest-list-heading" className="min-w-0 flex-1 truncate text-xl font-semibold">
            Guest list
          </h2>
          {guests.length > 0 && !readOnly && (
            <Button
              variant={selecting ? "default" : "outline"}
              size="sm"
              aria-pressed={selecting}
              onClick={() => {
                setSelecting(!selecting);
                setSelected(new Set());
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <ListChecks className="size-4" />
                {selecting ? "Done" : "Select"}
              </span>
            </Button>
          )}
          {guests.length > 0 && !inspect && (
            <RowActionsMenu
              label="More guest list actions"
              actions={[
                ...(readOnly ? [] : [{ id: "group", label: "Save as a group", icon: Users }]),
                { id: "csv", label: "Download CSV", icon: Download },
              ]}
              onAction={(id) => {
                if (id === "group") setSavingGroup(true);
                else downloadCsv(guests, { askKids, hasExchange, signups, questions, tags });
              }}
            />
          )}
        </div>

        {guests.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
              {(["all", "yes", "maybe", ...(summary.waitlist > 0 ? ["waitlist"] : []), "no", "pending"] as Filter[]).map((value) => {
                const count = value === "all" ? tagged.length : value === "declined" ? 0 : summary[value];
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={filter === value}
                    onClick={() => {
                      setFilter(value);
                      setSeen("all");
                    }}
                    className={cx(
                      "cursor-pointer rounded-full border px-3 py-1 text-sm font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11",
                      filter === value
                        ? "border-brand-solid bg-brand-solid text-primary_on-brand"
                        : "border-secondary text-secondary hover:border-primary",
                    )}
                  >
                    {value === "all" ? "All" : RSVP_LABELS[value]} ({count})
                  </button>
                );
              })}
            </div>
            {tags.length > 0 && (
              <div className="flex items-center gap-1">
                <TightSelect
                  ariaLabel="Tag"
                  value={tagFilter}
                  onChange={setTagFilter}
                  options={tagFilterOptions(tags, guests)}
                />
                {!readOnly && (
                  <Button variant="ghost" size="sm" onClick={() => setManagingTags(true)}>
                    <span className="inline-flex items-center gap-1.5">
                      <Tag className="size-4" />
                      Edit tags
                    </span>
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {filter === "pending" && seenTotal > 0 && (
          <div role="group" aria-label="How far they got" className="mt-2 flex flex-wrap gap-2">
            {(["all", ...SEEN_STATES.filter((state) => seenCounts[state] > 0 || seen === state)] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={seen === value}
                onClick={() => setSeen(value)}
                className={cx(
                  "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-9",
                  seen === value
                    ? "border-brand-solid bg-brand-primary text-brand-secondary"
                    : "border-secondary text-tertiary hover:border-primary",
                )}
              >
                {value === "all" ? `Everyone (${summary.pending})` : `${SEEN_LABELS[value]} (${seenCounts[value]})`}
              </button>
            ))}
          </div>
        )}

        {selecting && (
          <SelectionBar
            tags={tags}
            shown={shown}
            selected={selectedGuests}
            busy={tagging}
            onSelectAll={() => setSelected(new Set(shown.map((g) => g.id)))}
            onClear={() => setSelected(new Set())}
            onCombine={() => setCombining(true)}
            onAddToGroup={() => setAddingToGroup(true)}
            onEmail={
              sendSetup
                ? () =>
                    setComposing({
                      // Guests not sent anything yet get the invitation; anyone else, too, unless the host picks another.
                      kind: "invitation",
                      guestIds: selectedGuests.map((g) => g.id),
                    })
                : undefined
            }
            onTag={async (name) => {
              setTagging(true);
              const result = await actions.tagGuests(eventId, [...selected], name);
              setTagging(false);
              if (result.error) {
                toast.error(result.error);
                return;
              }
              toast.success(
                `Tagged ${selected.size === 1 ? "1 guest" : `${selected.size} guests`} ${result.tag?.name ?? name}`,
              );
              router.refresh();
            }}
            onUntag={async (tag) => {
              setTagging(true);
              const result = await actions.untagGuests(eventId, [...selected], tag.id);
              setTagging(false);
              if (result.error) {
                toast.error(result.error);
                return;
              }
              toast.success(`Took ${tag.name} off ${selected.size === 1 ? "1 guest" : `${selected.size} guests`}`);
              router.refresh();
            }}
          />
        )}

        {guests.length === 0 ? (
          <Card className="mt-4">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <UserPlus aria-hidden="true" className="size-8 text-brand-tertiary" />
              <p className="mt-3 font-medium">No guests yet</p>
              {!readOnly && (
                <p className="mt-1 max-w-sm text-sm text-tertiary">Add guests above, or share the event link.</p>
              )}
            </CardContent>
          </Card>
        ) : shown.length === 0 ? (
          <p className="mt-4 text-sm text-tertiary">No guests here yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-secondary rounded-xl border border-secondary">
            {shown.map((guest) => (
              <GuestRow
                key={guest.id}
                guest={guest}
                askKids={askKids}
                hasExchange={hasExchange}
                everyoneGives={everyoneGives}
                questions={questions}
                signups={signups}
                tags={tags}
                followActions={followActions}
                onEdit={readOnly && !inspect ? undefined : () => setEditingId(guest.id)}
                onlyLook={inspect}
                onMessage={!readOnly && canEmail(guest) && !guest.email_stopped ? () => setMessaging({ id: guest.id, name: guest.name }) : undefined}
                selecting={selecting}
                selected={selected.has(guest.id)}
                onSelect={(on) =>
                  setSelected((current) => {
                    const next = new Set(current);
                    if (on) next.add(guest.id);
                    else next.delete(guest.id);
                    return next;
                  })
                }
              />
            ))}
          </ul>
        )}

        {!readOnly && withoutEmail > 0 && (
          <p className="mt-3 text-sm text-tertiary">
            {withoutEmail === 1 ? "1 guest has" : `${withoutEmail} guests have`} no email address. To invite them, text
            or copy their RSVP link from Edit.
          </p>
        )}
      </section>

      {!readOnly && !addFirst && addSection}

      {combining && (
        <CombineDialog
          guests={selectedGuests}
          onClose={() => setCombining(false)}
          onCombine={async () => {
            const result = await actions.combineGuests(eventId, selectedGuests.map((g) => g.id));
            if (result.error) return result;
            setCombining(false);
            setSelected(new Set());
            setSelecting(false);
            toast.success("Combined into one invitation");
            router.refresh();
            return result;
          }}
        />
      )}

      {addingToGroup && (
        <AddToGroupDialog
          groups={groups}
          count={selectedGuests.length}
          defaultName={filteringTag?.name ?? eventTitle}
          onClose={() => setAddingToGroup(false)}
          onAdd={async (groupId, name) => {
            const result = await actions.addToGroup(eventId, selectedGuests.map((g) => g.id), groupId, name);
            if (result.error || !result.groupId) return { error: result.error ?? "They weren't added. Try again." };
            const target = result.groupId;
            const groupName = groups.find((g) => g.id === target)?.name ?? name?.trim() ?? "the group";
            const added = result.added ?? selectedGuests.length;
            const skipped = result.alreadyListed ?? 0;
            setAddingToGroup(false);
            setSelected(new Set());
            setSelecting(false);
            toast.success(
              `${added === 0 ? "Nobody new added" : `Added ${added} to “${groupName}”`}${skipped ? `. ${skipped} already in it.` : ""}`,
              { action: { label: "Open", onClick: () => router.push(`${basePath}/dashboard/groups/${target}`) } },
            );
            router.refresh();
            return { error: null };
          }}
        />
      )}

      {editingGuest && (
        <GuestDialog
          key={editingGuest.id}
          guest={editingGuest}
          eventId={eventId}
          maxPartySize={maxPartySize}
          rsvpLink={linkFor(editingGuest)}
          eventTitle={eventTitle}
          hostedBy={hostedBy}
          actions={actions}
          tags={tags}
          onlyLook={inspect}
          onClose={() => setEditingId(null)}
          onSaved={() => router.refresh()}
        />
      )}

      {composing && sendSetup && (
        <EventSendComposer
          open
          onOpenChange={(open) => {
            if (open) return;
            setComposing(null);
            setSelecting(false);
            setSelected(new Set());
          }}
          eventId={eventId}
          guests={guests}
          setup={sendSetup}
          start={composing}
          latest={latestContent(sends)}
          replyToEmail={replyToEmail}
          actions={sendActions}
        />
      )}

      {texting && (
        <TextInvitesDialog
          open
          guests={texting}
          eventTitle={eventTitle}
          hostedBy={hostedBy}
          linkFor={(guestId) => {
            const guest = guests.find((g) => g.id === guestId);
            return guest ? linkFor(guest) : "";
          }}
          markTexted={(guestId) => actions.markTexted(eventId, guestId)}
          onClose={(texted) => {
            setTexting(null);
            if (texted > 0) router.refresh();
          }}
        />
      )}

      {reminding && (
        <RemindDialog
          count={remindable.length}
          withoutEmail={unremindable}
          stopped={remindStopped}
          replyToEmail={replyToEmail}
          onSend={async (note) => {
            const result = await actions.sendReminders(eventId, { note });
            if (result.error) return result.error;
            const sent = result.sent ?? 0;
            toast.success(`Sent ${sent === 1 ? "1 reminder" : `${sent} reminders`}`);
            setReminding(false);
            router.refresh();
            return null;
          }}
          onClose={() => setReminding(false)}
        />
      )}

      {messaging && (
        <MessageGuestsDialog
          key={messaging.id}
          open
          onOpenChange={(open) => !open && setMessaging(null)}
          eventId={eventId}
          eventTitle={eventTitle}
          guest={messaging}
          sendAction={actions.sendMessage}
        />
      )}

      {managingTags && (
        <ManageTagsDialog
          tags={tags}
          guests={guests}
          onRename={(tagId, name) => actions.renameTag(eventId, tagId, name)}
          onDelete={(tagId) => actions.deleteTag(eventId, tagId)}
          onClose={() => setManagingTags(false)}
          onChanged={() => router.refresh()}
        />
      )}

      {pickingFollowed && (
        <InviteFollowedDialog
          people={followedPeople}
          onInvite={inviteFollowed}
          onClose={() => setPickingFollowed(false)}
        />
      )}

      {savingGroup && (
        <SaveGroupDialog
          eventId={eventId}
          defaultName={filteringTag?.name ?? eventTitle}
          guestCount={filteringTag ? tagged.length : guests.length}
          tag={filteringTag}
          basePath={basePath}
          saveAsGroup={actions.saveAsGroup}
          onClose={() => setSavingGroup(false)}
          onSaved={(groupId) => {
            setSavingGroup(false);
            router.push(`${basePath}/dashboard/groups/${groupId}`);
          }}
        />
      )}
    </div>
  );
}

/** One guest on the host's list, with their RSVP, answers and an Edit button. */
function GuestRow({
  guest,
  askKids,
  hasExchange,
  everyoneGives,
  questions,
  signups,
  tags,
  followActions,
  onEdit,
  onlyLook = false,
  onMessage,
  selecting,
  selected,
  onSelect,
}: {
  guest: EventGuest;
  askKids: boolean;
  hasExchange: boolean;
  everyoneGives: boolean;
  questions: RsvpQuestion[];
  signups?: Record<string, string[]>;
  tags: GuestTag[];
  followActions?: FollowActions;
  /** Left out for a co-host who can only view. */
  onEdit?: () => void;
  /** On the support page: onEdit opens the guest's details to look at, and there's no follow button. */
  onlyLook?: boolean;
  /** Writes to this guest by email. Left out for a guest with no email address, and for a co-host who can only view. */
  onMessage?: () => void;
  selecting: boolean;
  selected: boolean;
  onSelect: (selected: boolean) => void;
}) {
  const opened = seenState(guest);
  const guestTags = tagsOf(guest, tags);
  // A family: one invitation naming its people (src/lib/households.ts).
  const members = storedMembers(guest.members);
  const family = isHousehold(members);
  return (
    <li className={cx("flex items-start gap-3 p-4", selected && "bg-brand-primary")}>
      {selecting && (
        <Checkbox
          aria-label={`Select ${guest.name}`}
          size="md"
          isSelected={selected}
          onChange={onSelect}
          className="mt-2 max-sm:p-1"
        />
      )}
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary"
      >
        {family ? <Users className="size-4" /> : initialsFor(guest.name)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-primary">{guest.name}</span>
          <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", RSVP_STATUS_STYLES[guest.rsvp_status])}>
            {RSVP_LABELS[guest.rsvp_status]}
            {(guest.rsvp_status === "yes" || guest.rsvp_status === "maybe" || guest.rsvp_status === "waitlist") &&
            guest.party_size > 1
              ? ` · ${guest.party_size}`
              : ""}
            {askKids && (guest.rsvp_status === "yes" || guest.rsvp_status === "maybe") && guest.kids_count > 0
              ? ` (${guest.kids_count} ${guest.kids_count === 1 ? "kid" : "kids"})`
              : ""}
          </span>
          {opened && (
            <span
              className={cx("rounded-full px-2 py-0.5 text-xs font-medium", SEEN_STYLES[opened])}
              title={seenTitle(guest, opened)}
            >
              {opened === "bounced" && guest.email_stopped ? STOPPED_LABEL : SEEN_LABELS[opened]}
            </span>
          )}
          {hasExchange && guest.in_exchange && (
            <span className="rounded-full bg-mint-50 dark:bg-mint-500/10 px-2 py-0.5 text-xs font-medium text-mint-800 dark:text-mint-300">
              {everyoneGives
                ? guest.wishlist_url
                  ? "Wishlist added"
                  : "No wishlist yet"
                : `Gift exchange${guest.wishlist_url || guest.gift_ideas ? " · wishlist added" : ""}`}
            </span>
          )}
          {guestTags.map((tag) => (
            <GuestTagChip key={tag.id} name={tag.name} />
          ))}
        </div>
        {family && <p className="text-sm text-secondary">{membersLine(members, guest.rsvp_status)}</p>}
        {!family && (guest.rsvp_status === "yes" || guest.rsvp_status === "maybe") && partyLine(storedParty(guest.party)) && (
          <p className="text-sm text-secondary">{partyLine(storedParty(guest.party))}</p>
        )}
        {(guest.rsvp_status === "yes" || guest.rsvp_status === "maybe") && partyEmailsLine(storedParty(guest.party), family ? goingMembers(members).length : 1) && (
          <p className="text-xs break-words text-tertiary">
            {partyEmailsLine(storedParty(guest.party), family ? goingMembers(members).length : 1)}
          </p>
        )}
        <p className="truncate text-sm text-tertiary">
          {emailLabel(guest)}
          {moreEmailsLabel(hostMembers(guest.members), partyEmailCount(storedParty(guest.party)))
            ? ` ${moreEmailsLabel(hostMembers(guest.members), partyEmailCount(storedParty(guest.party)))}`
            : ""}
          {guest.phone ? ` · ${formatPhone(guest.phone)}` : ""}
          {guestPartyLimitNote(guest.max_party_size) ? ` · ${guestPartyLimitNote(guest.max_party_size)}` : ""}
          {" · "}
          {guest.added_by_guest ? "RSVPed from the event link" : sentLine(guest)}
        </p>
        {(guest.rsvp_status === "yes" || guest.rsvp_status === "maybe") &&
          answerLines(
            questions,
            storedAnswers(guest.answers),
            guest.name,
            goingMembers(members).map((m) => m.name),
            Array.isArray(guest.party) ? partyNames(storedParty(guest.party)) : null,
          ).map((line) => (
            <p key={line.label} className="mt-1 text-sm text-secondary">
              <span className="font-medium text-primary">{answerLabel(line.label)}</span> {line.value}
            </p>
          ))}
        {signups?.[guest.id] && signups[guest.id].length > 0 && (
          <p className="mt-1 text-sm text-secondary">
            <span className="font-medium text-primary">Signed up for:</span> {signups[guest.id].join(" · ")}
          </p>
        )}
        {guest.rsvp_note && <p className="mt-1 text-sm whitespace-pre-line text-secondary">“{guest.rsvp_note}”</p>}
      </div>
      {/* A guest with a Regibee account this host may be shown
          (src/lib/guest-follow-rules.ts). */}
      {guest.follow && !onlyLook && (
        <GuestFollowButton
          key={`${guest.follow.publicId}:${guest.follow.state}`}
          publicId={guest.follow.publicId}
          name={guest.name}
          state={guest.follow.state}
          followsYou={guest.follow.followsYou}
          {...followActions}
        />
      )}
      {onMessage && (
        <Button variant="ghost" size="icon-sm" aria-label={`Message ${guest.name}`} onClick={onMessage}>
          <Mail className="size-4" />
        </Button>
      )}
      {onEdit && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={onlyLook ? `See ${guest.name}` : `Edit ${guest.name}`}
          onClick={onEdit}
        >
          {onlyLook ? <Eye className="size-4" /> : <Pencil className="size-4" />}
        </Button>
      )}
    </li>
  );
}

/**
 * "Remind everyone who hasn't replied": the invitation again, to invited
 * guests with an email address who haven't replied and weren't reminded in
 * the last day, with a short note from the host on top. The automatic RSVP
 * reminder skips anyone this reached in the last two days.
 */
function RemindDialog({
  count,
  withoutEmail,
  stopped = 0,
  replyToEmail,
  onSend,
  onClose,
}: {
  count: number;
  /** Invited guests who haven't replied and have no email address. */
  withoutEmail: number;
  /** Guests who'd get it, but whose address Regibee stopped emailing after it bounced. */
  stopped?: number;
  replyToEmail: string | null;
  /** Sends it, and returns an error to show or null. */
  onSend: (note: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [note, setNote] = useState(DEFAULT_REMINDER_NOTE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const failed = await onSend(note);
    setBusy(false);
    if (failed) setError(failed);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Remind everyone who hasn&apos;t replied</DialogTitle>
          <DialogDescription>
            {count === 1 ? "1 guest gets" : `${count} guests get`} the invitation again, with your note.
            {replyToEmail ? ` Replies go to ${replyToEmail}.` : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={send} className="flex flex-col gap-4">
          <TextArea
            label="Note"
            value={note}
            onChange={setNote}
            rows={3}
            maxLength={MAX_REMINDER_NOTE_LENGTH}
            autoFocus
          />
          {withoutEmail > 0 && (
            <p className="text-sm text-tertiary">
              {withoutEmail === 1 ? "1 more has" : `${withoutEmail} more have`} no email address. Text them their link
              instead.
            </p>
          )}
          {stopped > 0 && <p className="text-sm text-tertiary">{stoppedNotice(stopped)}</p>}
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              <span className="inline-flex items-center gap-1.5">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {busy ? "Sending…" : `Send ${count === 1 ? "1 reminder" : `${count} reminders`}`}
              </span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The bar above the list while the host is choosing guests: how many are
 * chosen, and adding or taking off a tag for all of them at once.
 */
function SelectionBar({
  tags,
  shown,
  selected,
  busy,
  onSelectAll,
  onClear,
  onCombine,
  onAddToGroup,
  onEmail,
  onTag,
  onUntag,
}: {
  tags: GuestTag[];
  shown: EventGuest[];
  selected: EventGuest[];
  busy: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  /** Opens the dialog that combines the selected guests into one family. */
  onCombine: () => void;
  /** Opens the dialog that puts the selected guests in a group. */
  onAddToGroup: () => void;
  /** Opens the composer for the selected guests. Left out where sending opens no composer. */
  onEmail?: () => void;
  onTag: (name: string) => Promise<void>;
  onUntag: (tag: GuestTag) => Promise<void>;
}) {
  const count = selected.length;
  const removable = tagsOnGuests(selected, tags);
  const allShownSelected = shown.length > 0 && shown.every((g) => selected.some((s) => s.id === g.id));
  return (
    <div
      role="region"
      aria-label="Selected guests"
      className="sticky top-2 z-10 mt-3 flex flex-col gap-3 rounded-xl border border-brand bg-primary p-3 shadow-sm sm:flex-row sm:items-center"
    >
      <div className="flex shrink-0 items-center gap-3">
        <p className="text-sm font-medium text-primary" aria-live="polite">
          {count === 0 ? "Choose guests" : count === 1 ? "1 selected" : `${count} selected`}
        </p>
        <button
          type="button"
          onClick={allShownSelected ? onClear : onSelectAll}
          className="cursor-pointer text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11"
        >
          {allShownSelected ? "Clear" : `Select all ${shown.length}`}
        </button>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
        <GuestTagPicker
          tags={tags}
          label={count === 0 ? "Choose guests to tag" : "Add a tag"}
          disabled={count === 0 || busy}
          onPick={(name) => void onTag(name)}
          className="sm:w-56"
        />
        {removable.length > 0 && (
          <SelectField
            aria-label="Remove a tag"
            value=""
            disabled={busy}
            onChange={(id) => {
              const tag = removable.find((t) => t.id === id);
              if (tag) void onUntag(tag);
            }}
            placeholder="Remove a tag…"
            className="sm:w-48"
            options={removable.map((tag) => ({
              value: tag.id,
              label: `${tag.name} (${tag.count})`,
            }))}
          />
        )}
        <Button variant="outline" size="sm" onClick={onCombine} disabled={count < 2 || busy}>
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-4" />
            Combine into one invitation
          </span>
        </Button>
        <Button variant="outline" size="sm" onClick={onAddToGroup} disabled={count === 0 || busy}>
          <span className="inline-flex items-center gap-1.5">
            <UsersRound className="size-4" />
            Add to a group
          </span>
        </Button>
        {onEmail && (
          <Button size="sm" onClick={onEmail} disabled={count === 0 || busy}>
            <span className="inline-flex items-center gap-1.5">
              <Send className="size-4" />
              {count === 0 ? "Email" : `Email ${count}`}
            </span>
          </Button>
        )}
        {busy && <Loader2 aria-label="Saving" className="size-4 animate-spin text-tertiary" />}
      </div>
    </div>
  );
}

/**
 * "Combine into one invitation": shows the family the selected guests would
 * make, and what stops working, before the host confirms (planCombine in
 * src/lib/households.ts).
 */
function CombineDialog({
  guests,
  onClose,
  onCombine,
}: {
  guests: EventGuest[];
  onClose: () => void;
  onCombine: () => Promise<ActionResult>;
}) {
  const plan = planCombine(guests);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirm = async () => {
    setBusy(true);
    setError("");
    const result = await onCombine();
    setBusy(false);
    if (result.error) setError(result.error);
  };
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Combine into one invitation</DialogTitle>
          <DialogDescription>
            {plan.error === null
              ? `${plan.name} get one link and one RSVP, and pick who's coming.`
              : "These guests can't be combined yet."}
          </DialogDescription>
        </DialogHeader>
        {plan.error !== null ? (
          <p className="text-sm text-secondary">{plan.error}</p>
        ) : (
          <div className="flex flex-col gap-3">
            <ul className="flex flex-col gap-1 rounded-lg bg-secondary p-3 text-sm text-primary">
              {plan.members.map((m) => (
                <li key={m.id}>
                  {m.name}
                  {m.kid ? <span className="text-tertiary"> (kid)</span> : null}
                </li>
              ))}
            </ul>
            <p className="text-sm text-tertiary">
              {plan.email ? `Invitations go to ${plan.email}.` : "Nobody in it has an email address."}
              {plan.sentLinks > 0 &&
                ` ${plan.sentLinks === 1 ? "1 guest was" : `${plan.sentLinks} guests were`} already sent their own link, which will stop working.`}
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {plan.error === null ? "Cancel" : "Close"}
          </Button>
          {plan.error === null && (
            <Button onClick={confirm} disabled={busy}>
              {busy ? "Combining…" : "Combine"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const NEW_GROUP = "new";

/**
 * "Add to a group": puts the selected guests in one of the host's groups, or
 * a new one, so they're quick to invite next time. Families stay together.
 */
function AddToGroupDialog({
  groups,
  count,
  defaultName,
  onClose,
  onAdd,
}: {
  groups: GroupSummary[];
  count: number;
  defaultName: string;
  onClose: () => void;
  /** groupId is null for a new group named `name`. */
  onAdd: (groupId: string | null, name: string | null) => Promise<ActionResult>;
}) {
  const [choice, setChoice] = useState(groups[0]?.id ?? NEW_GROUP);
  const [name, setName] = useState(defaultName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const making = choice === NEW_GROUP;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await onAdd(making ? null : choice, making ? name : null);
    setBusy(false);
    if (result.error) setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add to a group</DialogTitle>
          <DialogDescription>
            Invite {count === 1 ? "this guest" : `these ${count} guests`} together next time. Families stay together.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="flex flex-col gap-4">
          {groups.length > 0 && (
            <SelectField
              label="Group"
              value={choice}
              onChange={setChoice}
              options={[
                ...groups.map((group) => ({ value: group.id, label: `${group.name} (${memberCountLabel(group.memberCount)})` })),
                { value: NEW_GROUP, label: "New group…" },
              ]}
            />
          )}
          {making && <Input label="New group's name" value={name} onChange={setName} maxLength={80} autoFocus />}
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Adding…" : count === 1 ? "Add 1 guest" : `Add ${count} guests`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Save as a group": names a new group made of everyone on the guest list.
 * The group keeps the list for next time (src/lib/groups.ts).
 */
function SaveGroupDialog({
  eventId,
  defaultName,
  guestCount,
  tag,
  saveAsGroup,
  onClose,
  onSaved,
}: {
  eventId: string;
  defaultName: string;
  guestCount: number;
  /** The tag the list is filtered by: only its guests go in the group. */
  tag: GuestTag | null;
  basePath: string;
  saveAsGroup: GuestManagerActions["saveAsGroup"];
  onClose: () => void;
  onSaved: (groupId: string) => void;
}) {
  const [name, setName] = useState(defaultName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await saveAsGroup(eventId, name, tag?.id ?? null);
    setBusy(false);
    if (result.error || !result.groupId) {
      setError(result.error ?? "The group wasn't made. Try again.");
      return;
    }
    toast.success(`Saved “${name.trim()}” as a group`);
    onSaved(result.groupId);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Save as a group</DialogTitle>
          <DialogDescription>
            Invite {tag ? `the ${guestCount === 1 ? "1 guest" : `${guestCount} guests`} tagged ${tag.name}` : `these ${guestCount === 1 ? "1 guest" : `${guestCount} guests`}`}{" "}
            together next time.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="flex flex-col gap-4">
          <Input label="Group name" value={name} onChange={setName} maxLength={80} autoFocus />
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save group"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function GuestDialog({
  guest,
  eventId,
  maxPartySize,
  rsvpLink,
  eventTitle,
  hostedBy,
  actions,
  tags,
  onlyLook = false,
  onClose,
  onSaved,
}: {
  guest: EventGuest;
  eventId: string;
  maxPartySize: number;
  rsvpLink: string;
  eventTitle: string;
  hostedBy: string | null;
  actions: GuestManagerActions;
  tags: GuestTag[];
  /** The support team's copy: everything shows as the host sees it, but nothing can be clicked except Close. */
  onlyLook?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(guest.name);
  const [email, setEmail] = useState(guest.email ?? "");
  const [phone, setPhone] = useState(guest.phone ?? "");
  const [status, setStatus] = useState<RsvpStatus>(guest.rsvp_status);
  const [partySize, setPartySize] = useState(String(Math.max(guest.party_size, 1)));
  // "event" uses the event's limit. A number is this guest's own.
  const [partyLimit, setPartyLimit] = useState(guest.max_party_size ? String(guest.max_party_size) : "event");
  const ownLimit = partyLimit === "event" ? null : Number(partyLimit);
  // A family's people (src/lib/households.ts): as saved, and as the host edits them.
  // Each person's own address comes from the host's loader (src/lib/family-emails.ts).
  const saved = hostMembers(guest.members);
  const family = isHousehold(saved);
  const [drafts, setDrafts] = useState<MemberDraft[]>(() => (family ? saved.map(draftFromMember) : []));
  const typedMembers = membersToSend(drafts);
  const membersChanged =
    JSON.stringify(typedMembers.map((d) => [d.id ?? null, d.name, d.kid, d.email])) !==
    JSON.stringify(saved.map((m) => [m.id, m.name, Boolean(m.kid), m.email ?? null]));
  const limit = family ? householdLimit(maxPartySize, ownLimit, saved.length) : partyLimitFor(maxPartySize, ownLimit);
  // Who's going, and the others they bring, picked from the people as saved.
  const [going, setGoing] = useState<string[]>(() => initialGoing(saved));
  const [extras, setExtras] = useState(() =>
    Math.min(Math.max(guest.party_size - goingMembers(saved).length, 0), extraSpots(limit, saved.length)),
  );
  const [busy, setBusy] = useState<"save" | "send" | "remove" | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  // After "Text it" opened Messages for a guest not invited yet: ask whether it went.
  const [askTexted, setAskTexted] = useState(false);

  // An email from the guest's account is theirs to change, not the host's.
  const detailsChanged =
    name.trim() !== guest.name ||
    (!guest.from_account && (email.trim().toLowerCase() || null) !== guest.email) ||
    (phone.trim() || null) !== (guest.phone ?? null) ||
    ownLimit !== (guest.max_party_size ?? null) ||
    membersChanged;
  // Opens the host's messaging app with the guest's own link in a text
  // (src/lib/text-invites.ts). Regibee sends nothing itself.
  const textHref = smsLink(
    guest.phone ?? null,
    textInviteMessage({ eventTitle, hostName: hostedBy, url: rsvpLink }),
    smsPlatform(typeof navigator !== "undefined" ? navigator.userAgent : ""),
  );
  // Regibee can't tell whether the text went, so the guest counts as invited
  // only once the host says they sent it.
  const markTexted = async () => {
    const result = await actions.markTexted(eventId, guest.id);
    setAskTexted(false);
    if (result.error) setError(result.error);
    else onSaved();
  };
  const familySize = going.length + extras;
  const rsvpChanged =
    status !== guest.rsvp_status ||
    ((status === "yes" || status === "maybe") &&
      (family
        ? familySize !== guest.party_size || going.join() !== goingMembers(saved).map((m) => m.id).join()
        : Number(partySize) !== guest.party_size));

  const save = async () => {
    setBusy("save");
    setError("");
    if (detailsChanged) {
      const result = await actions.updateGuest(eventId, guest.id, {
        name,
        email: email.trim() || null,
        phone: phone.trim() || null,
        maxPartySize: ownLimit,
        ...(membersChanged && { members: typedMembers.length >= 2 ? typedMembers : null }),
      });
      if (result.error) {
        setError(result.error);
        setBusy(null);
        return;
      }
    }
    if (rsvpChanged) {
      if (family && (status === "yes" || status === "maybe") && going.length === 0) {
        setError("Pick who's coming, or choose Can't go.");
        setBusy(null);
        return;
      }
      const result = family
        ? await actions.setRsvp(eventId, guest.id, status, familySize, going)
        : await actions.setRsvp(eventId, guest.id, status, Number(partySize));
      if (result.error) {
        setError(result.error);
        setBusy(null);
        return;
      }
    }
    setBusy(null);
    onSaved();
    onClose();
  };

  const sendInvite = async () => {
    setBusy("send");
    setError("");
    const result = await actions.sendInvites(eventId, [guest.id]);
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    toast.success(`Sent the invitation to ${guest.name}`);
    onSaved();
  };

  const remove = async () => {
    setBusy("remove");
    const result = await actions.removeGuest(eventId, guest.id);
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    onSaved();
    onClose();
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(rsvpLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{guest.name}</DialogTitle>
          <DialogDescription>{guestSteps(guest)}</DialogDescription>
          {bounceNote(guest) && <p className="text-sm text-error-primary">{bounceNote(guest)}</p>}
          {seenState(guest) === "email_opened" && <p className="text-sm text-tertiary">{EMAIL_OPEN_HINT}</p>}
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <ReadOnly on={onlyLook} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Name" value={name} onChange={setName} maxLength={100} />
            {guest.from_account ? (
              <Input
                label="Email"
                value={guest.email ?? "Private"}
                isDisabled
                hint={
                  guest.email_hidden
                    ? "Private to them. Invitations still reach it."
                    : "Only they can change it."
                }
              />
            ) : (
              <Input label="Email" type="email" value={email} onChange={setEmail} />
            )}
            <Input
              label="Phone (optional)"
              type="tel"
              value={phone}
              onChange={setPhone}
              maxLength={40}
              hint="For texting them their link. Only hosts see it."
            />
          </div>
          {drafts.length > 0 ? (
            <HouseholdMembersEditor members={drafts} onChange={setDrafts} />
          ) : (
            <Button
              variant="link"
              size="sm"
              className="self-start"
              onClick={() => setDrafts([memberDraft(name.trim()), memberDraft()])}
            >
              <span className="inline-flex items-center gap-1.5">
                <Users className="size-4" />
                Add family members
              </span>
            </Button>
          )}
          {drafts.length > 0 && typedMembers.length < 2 && (
            <p className="-mt-2 text-sm text-tertiary">Add two or more people to make this one invitation for a family.</p>
          )}
          <SegmentedControl
            label="RSVP"
            value={status}
            onChange={setStatus}
            // A waitlisted guest shows as waiting. The host can move them to going.
            options={hostRsvpChoices(guest.rsvp_status).map((value) => ({ value, label: RSVP_LABELS[value] }))}
          />
          {family && (status === "yes" || status === "maybe" || status === "waitlist") && (
            <HouseholdPicker
              members={saved}
              going={going}
              onChange={setGoing}
              extraLimit={extraSpots(limit, saved.length)}
              extras={extras}
              onExtras={setExtras}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {!family &&
              (status === "yes" || status === "maybe" || status === "waitlist") &&
              (limit > 1 || guest.party_size > 1) && (
              <QuantityField
                label="People"
                value={Number(partySize)}
                onChange={(value) => setPartySize(String(value))}
                max={Math.max(limit, guest.party_size)}
              />
            )}
            {family ? (
              <SelectField
                label="Can they bring others?"
                value={partyLimit}
                onChange={setPartyLimit}
                options={householdLimitOptions(saved.length, guest.max_party_size, MAX_PARTY_SIZE_LIMIT).map((option) => ({
                  value: option.limit === null ? "event" : String(option.limit),
                  label: option.label,
                }))}
              />
            ) : (
              <SelectField
                label="People per RSVP"
                value={partyLimit}
                onChange={setPartyLimit}
                options={guestPartyLimitOptions(maxPartySize, guest.max_party_size).map((option) => ({
                  value: option.limit === null ? "event" : String(option.limit),
                  label: option.label,
                }))}
              />
            )}
          </div>
          {guest.rsvp_note && <p className="text-sm text-secondary">Their note: “{guest.rsvp_note}”</p>}

          <GuestTagsField
            tags={tags}
            guestName={guest.name}
            tagIds={guest.tag_ids ?? []}
            onAdd={async (name) => {
              const result = await actions.tagGuests(eventId, [guest.id], name);
              if (!result.error) onSaved();
              return result;
            }}
            onRemove={async (tagId) => {
              const result = await actions.untagGuests(eventId, [guest.id], tagId);
              if (!result.error) onSaved();
              return result;
            }}
          />

          <div className="rounded-lg bg-secondary p-3">
            <p className="text-sm font-medium text-primary">Their invitation</p>
            <p className="mt-0.5 text-xs break-all text-tertiary">{rsvpLink}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={copyLink}>
                <span className="inline-flex items-center gap-1.5">
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied ? "Copied" : "Copy link"}
                </span>
              </Button>
              {/* A plain link styled as a button: Button's asChild drops onClick
                  from links, and this click is how the dialog knows to ask
                  whether the text went. */}
              <a
                href={textHref}
                onClick={() => !guest.invited_at && setAskTexted(true)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquareText className="size-4" />
                  Text it
                </span>
              </a>
              {canEmail(guest) && !readInviteMethod(guest.invite_method) && (
                <Button variant="outline" size="sm" onClick={sendInvite} disabled={busy !== null}>
                  <span className="inline-flex items-center gap-1.5">
                    {busy === "send" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    {guest.invited_at ? "Send invitation again" : "Send invitation"}
                  </span>
                </Button>
              )}
            </div>
            <SelectField
              label="Invited"
              className="mt-3"
              value={readInviteMethod(guest.invite_method) ?? ""}
              onChange={async (value) => {
                setError("");
                const result = await actions.setInviteMethod(eventId, guest.id, value || null);
                if (result.error) setError(result.error);
                else onSaved();
              }}
              options={[{ value: "", label: "By email or text" }, ...INVITE_METHODS.map((m) => ({ value: m.id, label: m.label }))]}
            />
            {askTexted && (
              <div className="mt-3 flex flex-wrap items-center gap-2" role="status">
                <p className="text-sm font-medium text-primary">Did you send it?</p>
                <Button size="sm" onClick={markTexted}>
                  Yes, mark as invited
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAskTexted(false)}>
                  No
                </Button>
              </div>
            )}
          </div>
          </ReadOnly>

          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}

          {onlyLook ? (
            <div className="flex justify-end">
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
            </div>
          ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {confirmRemove ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-secondary">Remove {guest.name}?</span>
                <Button variant="destructive" size="sm" onClick={remove} disabled={busy !== null}>
                  {busy === "remove" ? "Removing…" : "Remove"}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirmRemove(false)}>
                  Keep
                </Button>
              </div>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(true)}>
                <span className="inline-flex items-center gap-1.5 text-error-primary">
                  <Trash2 className="size-4" />
                  Remove guest
                </span>
              </Button>
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={save} disabled={busy !== null || (!detailsChanged && !rsvpChanged)}>
                {busy === "save" ? "Saving…" : "Save"}
              </Button>
            </div>
          </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
