"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  House,
  ListChecks,
  Loader2,
  MessageSquareText,
  MoreHorizontal,
  Search,
  Send,
  Tag,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { SelectField } from "@/components/base/select/select-field";
import { SegmentedControl } from "@/components/segmented-control";
import { EventResponses } from "@/components/event-responses";
import { GuestActivity } from "@/components/guest-activity";
import { guestActivity } from "@/lib/guest-activity";
import type { InvitationComments } from "@/lib/event-guest-list";
import { GuestTable, type GuestTableView } from "@/components/guest-table";
import { GuestTodos } from "@/components/guest-todos";
import { DIALOG_FOOTER_MENU, RowActionsMenu } from "@/components/row-actions-menu";
import { ReadOnly } from "@/components/read-only";
import { TightSelect } from "@/components/ui/tight-select";
import { GuestTagPicker, GuestTagsField, ManageTagsDialog } from "@/components/guest-tags";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GuestRowsForm } from "@/components/guest-rows-form";
import { InviteFollowedDialog } from "@/components/invite-followed-dialog";
import type { FollowActions } from "@/components/follow-button";
import {
  addEventGuests,
  addToFamily,
  combineGuests,
  leaveFamily,
  updateFamily,
  moveGuestInList,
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
  guestPartyLimitOptions,
  hostRsvpChoices,
  parseGuestList,
  RSVP_LABELS,
  summarizeRsvps,
  type EventGuest,
  type ParsedGuest,
  type RsvpStatus,
} from "@/lib/events";
import {
  cleanHouseholdName,
  defaultHouseholdName,
  familiesTogether,
  familyLimitOptions,
  familyOf,
  householdName,
  inFamily,
  planCombine,
} from "@/lib/households";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { GuestHistory } from "@/components/guest-history";
import { GuestFamilyCard } from "@/components/guest-family-card";
import { MAX_PARTY_SIZE_LIMIT } from "@/lib/party-limits";
import { membersToSend, type MemberDraft } from "@/components/household-members-editor";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { isRequest } from "@/lib/event-rsvp-rules";
import { canEmail } from "@/lib/guest-emails";
import { bounceNote, stoppedNotice } from "@/lib/email-bounces";
import type { InvitablePerson } from "@/lib/events-page-types";
import { memberCountLabel, type GroupSummary } from "@/lib/groups";
import {
  storedAnswers,
  type RsvpQuestion,
} from "@/lib/rsvp-questions";
import { cx } from "@/lib/utils/cx";
import {
  familySeenCounts,
  familySeenState,
  gridSends,
  guestTodos,
  matchesSearch,
  nextSort,
  sortGuests,
  type Sort,
} from "@/lib/guest-table";
import { moveFamilyInOrder, moveInFamily, withLocalOrder } from "@/lib/guest-order";
import type { DropTarget } from "@/lib/manual-order";
import { smsLink, smsPlatform, textInviteMessage, textQueue } from "@/lib/text-invites";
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
import { EMAIL_OPEN_HINT, SEEN_LABELS, SEEN_STATES, guestTimeline, seenState, type SeenState } from "@/lib/guest-opens";
import { deleteGuestTag, renameGuestTag, tagGuests, untagGuests } from "@/lib/actions/guest-tags";
import { setGuestInviteMethod } from "@/lib/actions/event-sends";
import { EventSendComposer, type ComposerStart, type SendActions } from "@/components/event-send-composer";
import { INVITE_METHODS, readInviteMethod, type EventSendSummary, type SendContent, type SendKind } from "@/lib/event-sends";
import type { SendSetup } from "@/lib/events-page-types";
import {
  ALL_TAGS,
  guestsWithTag,
  liveTagFilter,
  tagFilterOptions,
  tagsCsvCell,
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
  /** One person's answer. Each person in a family is their own guest. */
  setRsvp: (eventId: string, guestId: string, status: RsvpStatus) => Promise<ActionResult>;
  updateGuest: (
    eventId: string,
    guestId: string,
    changes: {
      name: string;
      email: string | null;
      phone?: string | null;
      maxPartySize?: number | null;
      kid?: boolean;
    },
  ) => Promise<ActionResult>;
  /** Puts guests the host picked in one family (planCombine). */
  combineGuests: (eventId: string, guestIds: string[]) => Promise<ActionResult & { guestId?: string }>;
  /** Adds people to a guest's family (src/lib/households.ts). */
  addToFamily: (
    eventId: string,
    guestId: string,
    people: { name: string; kid?: boolean; email?: string | null }[],
  ) => Promise<ActionResult & { added?: number }>;
  /** Takes a guest out of their family. */
  leaveFamily: (eventId: string, guestId: string) => Promise<ActionResult>;
  /** Names a guest's family (null for the name made from its people) and puts its people in order. */
  updateFamily: (eventId: string, guestId: string, changes: { name?: string | null; order?: string[] }) => Promise<ActionResult>;
  /** Moves a guest's whole family, or the guest alone, on the guest list (src/lib/guest-order.ts). */
  moveGuest: (eventId: string, guestId: string, target: DropTarget) => Promise<ActionResult>;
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
   * "Save to a group": the chosen guests go in one of the host's groups, or a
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
  addToFamily,
  leaveFamily,
  updateFamily,
  moveGuest: moveGuestInList,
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
  /** The RSVP asks how many children are coming. */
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
  /** The invitation's comments, for the activity list. */
  comments?: InvitationComments["comments"];
  /** The event's time zone, for the activity list's times. */
  timeZone?: string | null;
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

type Filter = "all" | RsvpStatus | "not_sent";


function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function guestSteps(guest: EventGuest): string {
  const steps = guestTimeline(guest).map((step) => `${step.label} ${formatShortDate(step.at)}`);
  if (steps.length === 0) return guest.invited_at ? "No reply yet" : "Not invited yet";
  return guest.rsvp_status === "pending" ? `${steps.join(" · ")} · No reply yet` : steps.join(" · ");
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
  // One row per person, with their family when they're in one (src/lib/households.ts).
  const familyName = (g: EventGuest) => (g.household_id ? householdName(familyOf(g, guests)) : "");
  const families = guests.some((g) => familyOf(g, guests).length >= 2);
  const rows = [
    [
      "Name",
      ...(families ? ["Family"] : []),
      "Email",
      "RSVP",
      ...(askKids || guests.some((g) => g.is_kid) ? ["Child"] : []),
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
    ...familiesTogether(guests).map((g) => [
      g.name,
      ...(families ? [familyOf(g, guests).length >= 2 ? familyName(g) : ""] : []),
      g.email ?? (g.email_hidden ? "Private" : null),
      RSVP_LABELS[g.rsvp_status],
      ...(askKids || guests.some((x) => x.is_kid) ? [g.is_kid ? "Child" : ""] : []),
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
  guests: serverGuests,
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
  comments,
  timeZone = null,
  sendSetup,
  sends = [],
  sendActions,
}: EventGuestManagerProps) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...actionOverrides };
  // A row the host just dragged shows in its new place at once, until the
  // server's list comes back with it (src/lib/guest-order.ts). A new list
  // from the server replaces it.
  const serverKey = serverGuests.map((g) => `${g.id}:${g.household_position ?? ""}`).join(",");
  const [moved, setMoved] = useState<{ key: string; order: string[] | null; positions: Record<string, number> | null } | null>(null);
  const guests = moved && moved.key === serverKey ? withLocalOrder(serverGuests, moved.order, moved.positions) : serverGuests;
  const moveGuests = async (
    next: { order?: string[]; positions?: Record<string, number> },
    save: () => Promise<ActionResult>,
  ) => {
    const before = moved && moved.key === serverKey ? moved : null;
    setMoved({
      key: serverKey,
      order: next.order ?? before?.order ?? null,
      positions: next.positions ? { ...before?.positions, ...next.positions } : (before?.positions ?? null),
    });
    const result = await save();
    if (result.error) {
      toast.error(result.error);
      setMoved(before);
      return;
    }
    router.refresh();
  };
  const [filter, setFilter] = useState<Filter>("all");
  // The table (src/components/guest-table.tsx): its view, sort, family grouping and search.
  const [view, setView] = useState<GuestTableView>("answers");
  const [sort, setSort] = useState<Sort | null>(null);
  const [groupFamilies, setGroupFamilies] = useState(true);
  const [search, setSearch] = useState("");
  const hasFamilies = guests.some((g) => inFamily(g, guests));
  // Guest tags (src/lib/guest-tags.ts): the tag filter, and choosing several
  // guests to tag at once.
  const [chosenTag, setTagFilter] = useState<TagFilter>(ALL_TAGS);
  const tagFilter = liveTagFilter(tags, chosenTag);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [tagging, setTagging] = useState(false);
  const [managingTags, setManagingTags] = useState(false);
  const [combining, setCombining] = useState(false);
  const [takingOut, setTakingOut] = useState(false);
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
  const textable = textQueue(guests);
  // What needs the host, above the list (src/lib/guest-table.ts).
  const todos = guestTodos(guests, now);
  // Not sent anything that counts as an invitation, among the guests the tag filter shows.
  const taggedTodos = guestTodos(tagged, now);
  const notSentIds = new Set([...taggedTodos.toEmail, ...taggedTodos.toText, ...taggedTodos.noWay].map((g) => g.id));
  const notSentCount = notSentIds.size;
  // The Emails view: a column for each email sent or waiting to go.
  const columns = gridSends(sends);
  const byFilter =
    filter === "all" ? tagged : filter === "not_sent" ? tagged.filter((g) => notSentIds.has(g.id)) : tagged.filter((g) => g.rsvp_status === filter);
  const shown = byFilter
    // Someone reached through a family member's email counts as far as that email got.
    .filter((g) => filter !== "pending" || seen === "all" || familySeenState(g, guests) === seen)
    .filter((g) => matchesSearch(g, search));
  // How far each guest got, among the guests the tag filter shows.
  const seenCounts = familySeenCounts(tagged, guests);
  const seenTotal = SEEN_STATES.reduce((sum, state) => sum + seenCounts[state], 0);
  const selectedGuests = guests.filter((g) => selected.has(g.id));
  const filteringTag = tagFilter === ALL_TAGS || tagFilter === "none" ? null : (tags.find((t) => t.id === tagFilter) ?? null);
  const editingGuest = guests.find((g) => g.id === editingId) ?? null;

  const pastePreview = useMemo(() => parseGuestList(pasted, { phones: true }), [pasted]);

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
                placeholder={"Glinda Upland, glinda@example.com\nElphaba Thropp <elphie@example.com>\nNessa Thropp, (415) 555-0134"}
                hint="One guest per line: name, email and phone."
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
      {/* The counts, in one line: people going first, since that's what a host plans for. */}
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="text-2xl font-bold">
          {allSummary.attending} going{capacity ? <span className="text-base font-medium text-tertiary"> of {capacity}</span> : null}
        </p>
        <p className="text-sm text-tertiary">
          {[
            askKids && kidsComing > 0 ? `${kidsComing} ${kidsComing === 1 ? "child" : "children"}` : null,
            spotsLeft === 0 ? "Full" : null,
            allSummary.waitlist > 0 ? `${allSummary.waitlist} waiting` : null,
            `${allSummary.maybeHeadcount} maybe`,
            `${allSummary.no} can't go`,
            `${allSummary.pending} no reply`,
            `${allSummary.invited} of ${allSummary.guests} invited`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      {!readOnly && confirming && (
        <div className="flex flex-col gap-3 rounded-2xl bg-brand-primary p-4 sm:flex-row sm:items-center sm:justify-between">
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
      )}

      {!readOnly && !confirming && (
        <GuestTodos
          todos={todos}
          textCount={textable.length}
          onSendInvitations={() =>
            sendSetup
              ? // Stopped addresses go in too, so the composer says why they're
                // skipped, and so does anyone their family's addresses reach.
                setComposing({
                  kind: "invitation",
                  guestIds: guests
                    .filter((g) => (canEmail(g) || todos.toEmail.includes(g)) && !g.invited_at && g.rsvp_status === "pending")
                    .map((g) => g.id),
                })
              : setConfirming("invite")
          }
          onText={() => setTexting(textable.map((g) => ({ id: g.id, name: g.name, phone: g.phone as string })))}
          onRemind={() =>
            sendSetup
              ? setComposing({ kind: "reminder", guestIds: remindableGuests(guests, now, canEmail).map((g) => g.id) })
              : setReminding(true)
          }
          onOpen={setEditingId}
        />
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
        {/* The heading keeps its line, even on a phone: the view switch and
            Select sit beside it, and the rest are in the "…" menu. */}
        <div className="flex items-center gap-2">
          <h2 id="guest-list-heading" className="min-w-0 flex-1 truncate text-xl font-semibold">
            Guest list
          </h2>
          {guests.length > 0 && columns.length > 0 && (
            <SegmentedControl<GuestTableView>
              label="Columns"
              hideLabel
              value={view}
              onChange={setView}
              options={[
                { value: "answers", label: "Answers" },
                { value: "emails", label: "Emails" },
              ]}
              className="w-44 max-sm:w-36"
            />
          )}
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
            <label className="relative w-full sm:w-56">
              <span className="sr-only">Search guests</span>
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-quaternary" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search guests"
                className="h-9 w-full rounded-lg border border-primary bg-primary pr-3 pl-9 text-sm text-primary shadow-xs outline-none placeholder:text-placeholder focus:ring-2 focus:ring-brand-solid max-sm:h-11"
              />
            </label>
            <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
              {(
                [
                  "all",
                  "yes",
                  "maybe",
                  ...(summary.waitlist > 0 ? ["waitlist"] : []),
                  "no",
                  "pending",
                  ...(notSentCount > 0 || filter === "not_sent" ? ["not_sent"] : []),
                ] as Filter[]
              ).map((value) => {
                const count =
                  value === "all" ? tagged.length : value === "not_sent" ? notSentCount : value === "declined" ? 0 : summary[value];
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
                    {value === "all" ? "All" : value === "not_sent" ? "Not sent" : RSVP_LABELS[value]} ({count})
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
            {hasFamilies && (
              <button
                type="button"
                aria-pressed={groupFamilies}
                onClick={() => setGroupFamilies(!groupFamilies)}
                className={cx(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11",
                  groupFamilies
                    ? "border-brand-solid bg-brand-primary text-brand-secondary"
                    : "border-secondary text-secondary hover:border-primary",
                )}
              >
                <Users aria-hidden="true" className="size-3.5" />
                Group families
              </button>
            )}
            {/* A sort shows another order only while it's on. Clearing it shows the list's own order, as the hosts dragged it. */}
            {sort && (
              <button
                type="button"
                onClick={() => setSort(null)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-secondary px-3 py-1 text-sm font-medium text-secondary transition outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11"
              >
                <X aria-hidden="true" className="size-3.5" />
                Clear sort
              </button>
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
            onTakeOut={selectedGuests.some((g) => inFamily(g, guests)) ? () => setTakingOut(true) : undefined}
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
          <p className="mt-4 text-sm text-tertiary">{search.trim() ? "No guests match." : "No guests here yet."}</p>
        ) : (
          <GuestTable
            guests={sortGuests(shown, sort, { groupFamilies, everyone: guests })}
            everyone={guests}
            groupFamilies={groupFamilies}
            view={columns.length > 0 ? view : "answers"}
            sort={sort}
            onSort={(key) => setSort(nextSort(sort, key))}
            reorder={
              readOnly || sort || !groupFamilies || selecting
                ? undefined
                : {
                    moveFamily: (guestId, target) =>
                      moveGuests({ order: moveFamilyInOrder(guests, guestId, target) }, () =>
                        actions.moveGuest(eventId, guestId, target),
                      ),
                    moveInFamily: (guestId, target) => {
                      const order = moveInFamily(guests, guestId, target);
                      if (!order) return;
                      moveGuests({ positions: Object.fromEntries(order.map((id, index) => [id, index])) }, () =>
                        actions.updateFamily(eventId, guestId, { order }),
                      );
                    },
                  }
            }
            sends={columns}
            askKids={askKids}
            questions={questions}
            signups={signups}
            hasExchange={hasExchange}
            everyoneGives={everyoneGives}
            tags={tags}
            followActions={followActions}
            onOpen={readOnly && !inspect ? undefined : setEditingId}
            onlyLook={inspect}
            onMessage={readOnly ? undefined : (guest) => setMessaging({ id: guest.id, name: guest.name })}
            canMessage={(guest) => canEmail(guest) && !guest.email_stopped}
            selecting={selecting}
            selected={selected}
            onSelect={(id, on) =>
              setSelected((current) => {
                const next = new Set(current);
                if (on) next.add(id);
                else next.delete(id);
                return next;
              })
            }
          />
        )}
      </section>

      {!readOnly && !addFirst && addSection}

      <EventResponses
        questions={questions}
        guests={guests}
        onOpenGuest={readOnly && !inspect ? undefined : setEditingId}
      />

      <GuestActivity
        activity={guestActivity(guests, comments)}
        timeZone={timeZone}
        onOpenGuest={readOnly && !inspect ? undefined : setEditingId}
      />

      {combining && (
        <CombineDialog
          guests={selectedGuests}
          everyone={guests}
          onClose={() => setCombining(false)}
          onCombine={async () => {
            const result = await actions.combineGuests(eventId, selectedGuests.map((g) => g.id));
            if (result.error) return result;
            setCombining(false);
            setSelected(new Set());
            setSelecting(false);
            toast.success("Made a family");
            router.refresh();
            return result;
          }}
        />
      )}

      {takingOut && (
        <TakeOutDialog
          guests={selectedGuests.filter((g) => inFamily(g, guests))}
          everyone={guests}
          onClose={() => setTakingOut(false)}
          onTakeOut={async (ids) => {
            for (const id of ids) {
              const result = await actions.leaveFamily(eventId, id);
              if (result.error) return result;
            }
            setTakingOut(false);
            setSelected(new Set());
            setSelecting(false);
            toast.success(ids.length === 1 ? "Took 1 person out of their family" : `Took ${ids.length} people out of their families`);
            router.refresh();
            return { error: null };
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
          everyone={guests}
          onOpenGuest={setEditingId}
          askKids={askKids}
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
          hostName={sendSetup?.hostName ?? hostedBy}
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
  onTakeOut,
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
  /** Opens the dialog that takes the selected guests out of their families, when any are in one. */
  onTakeOut?: () => void;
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
            <House className="size-4" />
            Make a family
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
        {/* Less-used and destructive actions wait in a menu so "Make a family" doesn't sit next to groups. */}
        <Dropdown.Root>
          <Button
            variant="ghost"
            size="icon"
            aria-label="More for the selected guests"
            className="size-9"
            disabled={count === 0 || busy}
          >
            <MoreHorizontal className="size-4" />
          </Button>
          <Dropdown.Popover placement="bottom end" className="w-56">
            <Dropdown.Menu
              aria-label="More for the selected guests"
              selectionMode="none"
              onAction={(key) => {
                if (key === "save-to-group") onAddToGroup();
                else if (key === "take-out") onTakeOut?.();
              }}
            >
              <Dropdown.Item id="save-to-group" icon={Users} label="Save to a group" />
              {onTakeOut && <Dropdown.Separator />}
              {onTakeOut && <Dropdown.Item id="take-out" icon={UserMinus} label="Take out of family" destructive />}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown.Root>
        {busy && <Loader2 aria-label="Saving" className="size-4 animate-spin text-tertiary" />}
      </div>
    </div>
  );
}

/**
 * Select → "Take out of family": each picked guest leaves their family and
 * keeps their own link and answer. A family left with one person is someone
 * on their own again. Rare, so it asks first and names everyone it changes.
 */
function TakeOutDialog({
  guests,
  everyone,
  onClose,
  onTakeOut,
}: {
  /** The selected guests who are in a family. */
  guests: EventGuest[];
  everyone: EventGuest[];
  onClose: () => void;
  onTakeOut: (ids: string[]) => Promise<ActionResult>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirm = async () => {
    setBusy(true);
    setError("");
    const result = await onTakeOut(guests.map((g) => g.id));
    setBusy(false);
    if (result.error) setError(result.error);
  };
  const count = guests.length;
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{count === 1 ? `Take ${guests[0].name} out of their family?` : `Take ${count} people out of their families?`}</DialogTitle>
          <DialogDescription>They keep their own link and answer, but can&apos;t answer for anyone else.</DialogDescription>
        </DialogHeader>
        <ul className="flex flex-col gap-1 rounded-lg bg-secondary p-3 text-sm text-primary">
          {guests.map((g) => (
            <li key={g.id}>
              {g.name} <span className="text-tertiary">· {householdName(familyOf(g, everyone))}</span>
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={confirm} disabled={busy}>
            {busy ? "Saving…" : "Take out"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Make a family": shows who the family will be before the host confirms
 * (planCombine in src/lib/households.ts). Each person keeps their own link
 * and answer; any of them can then answer for all of them.
 */
function CombineDialog({
  guests,
  everyone,
  onClose,
  onCombine,
}: {
  guests: EventGuest[];
  everyone: EventGuest[];
  onClose: () => void;
  onCombine: () => Promise<ActionResult>;
}) {
  const plan = planCombine(guests, everyone);
  const people = plan.error === null ? everyone.filter((g) => plan.ids.includes(g.id)) : [];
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
          <DialogTitle>Make a family</DialogTitle>
          <DialogDescription>
            {plan.error === null ? "Any of them can RSVP for everyone." : "These guests can't be a family yet."}
          </DialogDescription>
        </DialogHeader>
        {plan.error !== null ? (
          <p className="text-sm text-secondary">{plan.error}</p>
        ) : (
          <ul className="flex flex-col gap-1 rounded-lg bg-secondary p-3 text-sm text-primary">
            {people.map((g) => (
              <li key={g.id}>
                {g.name}
                {g.is_kid ? <span className="text-tertiary"> (child)</span> : null}
              </li>
            ))}
          </ul>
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
              {busy ? "Saving…" : "Make a family"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const NEW_GROUP = "new";

/**
 * "Save to a group": puts the selected guests in one of the host's groups, or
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
          <DialogTitle>Save to a group</DialogTitle>
          <DialogDescription>
            {count === 1
              ? "This guest will be saved as a Group under your Events tab, so you can easily invite them to a future event."
              : `These ${count} guests will be saved as a Group under your Events tab, so you can easily invite them to a future event.`}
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
  everyone,
  onOpenGuest,
  askKids,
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
  /** Every guest, for the guest's family. */
  everyone: EventGuest[];
  /** Opens another guest's details, from the family list. */
  onOpenGuest: (guestId: string) => void;
  askKids: boolean;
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
  const [child, setChild] = useState(Boolean(guest.is_kid));
  // "event" uses the family's size, or the event's limit for someone on their own.
  const [partyLimit, setPartyLimit] = useState(guest.max_party_size ? String(guest.max_party_size) : "event");
  const ownLimit = partyLimit === "event" ? null : Number(partyLimit);

  // The guest's whole family, them included, in the family's order
  // (src/lib/households.ts). A guest on their own is a family of one.
  const family = guest.household_id ? familyOf(guest, everyone) : [guest];
  const inAFamily = family.length >= 2;
  const savedOrder = family.map((g) => g.id);
  const savedKey = savedOrder.join(",");
  // The order the host dragged the family into, until it's saved. A new
  // order from the server, after a save or a change elsewhere, replaces it.
  const [dragged, setDragged] = useState({ key: savedKey, ids: savedOrder });
  const order = dragged.key === savedKey ? dragged.ids : savedOrder;
  const orderChanged = order.join(",") !== savedKey;
  const byId = new Map(family.map((g) => [g.id, g]));
  const people = order.map((id) => byId.get(id)).filter((g): g is EventGuest => Boolean(g));
  const [familyName, setFamilyName] = useState(guest.household_name ?? "");
  const nameChanged = cleanHouseholdName(familyName) !== (guest.household_name ?? null);
  const [drafts, setDrafts] = useState<MemberDraft[]>([]);
  const typedMembers = membersToSend(drafts);
  const defaultName = defaultHouseholdName([...people, ...typedMembers]);

  // How the guest was invited, shown at once while it saves. "email" is
  // email or text, saved as null. An empty value would draw like a placeholder.
  const [inviteMethod, setInviteMethod] = useState<string>(readInviteMethod(guest.invite_method) ?? "email");
  const [busy, setBusy] = useState<"save" | "send" | "remove" | "family" | null>(null);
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
    child !== Boolean(guest.is_kid);
  const familyChanged = typedMembers.length > 0 || (inAFamily && orderChanged) || ((inAFamily || typedMembers.length > 0) && nameChanged);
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
  const rsvpChanged = status !== guest.rsvp_status;

  const save = async () => {
    setBusy("save");
    setError("");
    const fail = (message: string) => {
      setError(message);
      setBusy(null);
    };
    if (detailsChanged) {
      const result = await actions.updateGuest(eventId, guest.id, {
        name,
        email: email.trim() || null,
        phone: phone.trim() || null,
        maxPartySize: ownLimit,
        kid: child,
      });
      if (result.error) return fail(result.error);
    }
    if (rsvpChanged) {
      const result = await actions.setRsvp(eventId, guest.id, status);
      if (result.error) return fail(result.error);
    }
    if (typedMembers.length > 0) {
      const result = await actions.addToFamily(eventId, guest.id, typedMembers);
      if (result.error) return fail(result.error);
    }
    if ((inAFamily || typedMembers.length > 0) && (nameChanged || orderChanged)) {
      const result = await actions.updateFamily(eventId, guest.id, {
        ...(nameChanged ? { name: cleanHouseholdName(familyName) } : {}),
        ...(inAFamily && orderChanged ? { order } : {}),
      });
      if (result.error) return fail(result.error);
    }
    setBusy(null);
    onSaved();
    onClose();
  };

  // The rare family changes save at once, after the card asks.
  const takeOut = async (personId: string) => {
    setBusy("family");
    setError("");
    const result = await actions.leaveFamily(eventId, personId);
    setBusy(null);
    if (result.error) setError(result.error);
    else onSaved();
  };

  const setEveryone = async (answer: RsvpStatus) => {
    setBusy("family");
    setError("");
    // A request to join is approved or declined, never set by hand.
    for (const person of family.filter((g) => !isRequest(g.rsvp_status))) {
      const result = await actions.setRsvp(eventId, person.id, answer);
      if (result.error) {
        setError(result.error);
        break;
      }
    }
    setStatus(answer);
    setBusy(null);
    onSaved();
  };

  const changeInviteMethod = async (value: string) => {
    const before = inviteMethod;
    setInviteMethod(value);
    setError("");
    const result = await actions.setInviteMethod(eventId, guest.id, readInviteMethod(value));
    if (result.error) {
      setInviteMethod(before);
      setError(result.error);
    } else onSaved();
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

  const showChild = askKids || Boolean(guest.is_kid);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{guest.name}</DialogTitle>
          <DialogDescription>{guestSteps(guest)}</DialogDescription>
          {/* A guest with an account this host may be shown (src/lib/guest-follow-rules.ts).
              It opens a new tab, so anything typed here stays. */}
          {guest.follow && !onlyLook && (
            <Link
              href={guest.follow.path}
              target="_blank"
              className="self-start text-sm font-medium text-brand-tertiary hover:underline max-sm:self-center"
            >
              See profile<span className="sr-only"> of {guest.name} (opens a new tab)</span>
            </Link>
          )}
          {bounceNote(guest) && <p className="text-sm text-error-primary">{bounceNote(guest)}</p>}
          {seenState(guest) === "email_opened" && <p className="text-sm text-tertiary">{EMAIL_OPEN_HINT}</p>}
        </DialogHeader>
        {/* min-w-0: the invitation link is one long word, and without it the
            dialog's content grows to the link's width on a phone. */}
        <div className="flex min-w-0 flex-col gap-5">
          <ReadOnly on={onlyLook} className="flex min-w-0 flex-col gap-5">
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
            {showChild && (
              // Lines up with the phone field beside it, under the space its label takes.
              <div className="flex items-start sm:pt-[34px]">
                <Checkbox isSelected={child} onChange={setChild} label="Child" />
              </div>
            )}
          </div>
          <SegmentedControl
            label="RSVP"
            value={status}
            onChange={setStatus}
            // A waitlisted guest shows as waiting. The host can move them to going.
            options={hostRsvpChoices(guest.rsvp_status).map((value) => ({ value, label: RSVP_LABELS[value] }))}
          />
          {guest.rsvp_note && <p className="-mt-2 text-sm text-secondary">Their note: “{guest.rsvp_note}”</p>}

          <GuestHistory entries={guest.other_events ?? []} />

          <GuestFamilyCard
            current={guest.id}
            people={people}
            onReorder={(ids) => setDragged({ key: savedKey, ids })}
            name={familyName}
            onNameChange={setFamilyName}
            defaultName={defaultName}
            drafts={drafts}
            onDraftsChange={setDrafts}
            onOpenPerson={onOpenGuest}
            onTakeOut={takeOut}
            onSetEveryone={setEveryone}
            busy={busy !== null}
            footer={
              <SelectField
                label={inAFamily ? "Can the family add more people?" : "People per RSVP"}
                value={partyLimit}
                onChange={setPartyLimit}
                options={(inAFamily
                  ? familyLimitOptions(family.length, guest.max_party_size, MAX_PARTY_SIZE_LIMIT)
                  : guestPartyLimitOptions(maxPartySize, guest.max_party_size)
                ).map((option) => ({
                  value: option.limit === null ? "event" : String(option.limit),
                  label: option.label,
                }))}
              />
            }
          />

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

          <section aria-label="Their invitation" className="flex flex-col gap-3 rounded-xl border border-secondary p-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <h3 className="flex items-center gap-1.5 text-sm font-medium text-secondary">
                <Send className="size-4 text-fg-quaternary" aria-hidden />
                Their invitation
              </h3>
              <p className="truncate text-xs text-tertiary" title={rsvpLink}>
                {rsvpLink}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={copyLink}>
                <span className="inline-flex items-center gap-1.5">
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied ? "Copied" : "Copy link"}
                </span>
              </Button>
              {/* This click is how the dialog knows to ask whether the text went. */}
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
              {canEmail(guest) && !readInviteMethod(inviteMethod) && (
                <Button variant="outline" size="sm" onClick={sendInvite} disabled={busy !== null}>
                  <span className="inline-flex items-center gap-1.5">
                    {busy === "send" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    {guest.invited_at ? "Send invitation again" : "Send invitation"}
                  </span>
                </Button>
              )}
            </div>
            {askTexted && (
              <div className="flex flex-wrap items-center gap-2" role="status">
                <p className="text-sm font-medium text-primary">Did you send it?</p>
                <Button size="sm" onClick={markTexted}>
                  Yes, mark as invited
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAskTexted(false)}>
                  No
                </Button>
              </div>
            )}
            <SelectField
              label="Invited"
              value={inviteMethod}
              onChange={(value) => void changeInviteMethod(value)}
              options={[{ value: "email", label: "By email or text" }, ...INVITE_METHODS.map((m) => ({ value: m.id, label: m.label }))]}
            />
          </section>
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
              // Removing a guest is rare, so it waits in a "…" menu, as in the
              // edit item dialog. It still asks first, in this line.
              <RowActionsMenu
                label="More actions"
                placement="top start"
                className={DIALOG_FOOTER_MENU}
                disabled={busy !== null}
                actions={[{ id: "remove", label: "Remove guest", icon: Trash2, destructive: true }]}
                onAction={() => setConfirmRemove(true)}
              />
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={save} disabled={busy !== null || (!detailsChanged && !rsvpChanged && !familyChanged)}>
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
