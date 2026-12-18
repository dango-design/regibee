"use client";

// The composer: the email a host sends to the guests they picked, with a
// preview of it as each guest gets it (src/lib/event-sends.ts). It fills the
// screen, like the invitation designer: the form on one side, the email on
// the other, each scrolling by itself, and the buttons always in view. The guest
// list opens it with the guests chosen there, and the Messages tab opens it
// for a new message, a draft or a scheduled send, with what it's for already
// picked. It also edits the reminder Regibee sends by itself
// (ComposerStart.automatic). Send and Schedule ask first, naming who gets it
// (SendConfirmDialog). Sending now then waits a few seconds so the host can
// undo it (startUndoableSend); sending later saves it for the hourly job.

import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, ChevronDown, Loader2, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { SelectField } from "@/components/base/select/select-field";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { EmailPane } from "@/components/email-pane";
import { Segmented } from "@/components/invitation-studio";
import { SegmentedControl } from "@/components/segmented-control";
import { SendGuestPicker, SendGuestRow } from "@/components/send-guest-picker";
import { CONFIRM_CLOSE_MS, SendConfirmDialog } from "@/components/send-confirm-dialog";
import { composerConfirm, messageConfirm, type SendConfirm } from "@/lib/send-confirm";
import { SITE_UPDATED_COPY, answerFrom } from "@/lib/action-answer";
import { eventInvitationHtml } from "@/lib/email-templates";
import { MESSAGE_AUDIENCES, addDays, familyEmails, type MessageAudience } from "@/lib/event-updates";
import { formatShortEventDate } from "@/lib/events";
import {
  GIFT_CHOICES,
  MAX_SEND_FROM_LENGTH,
  MAX_SEND_SUBJECT_LENGTH,
  cleanSendContent,
  defaultSendContent,
  defaultSendSubject,
  giftChoice,
  greetingName,
  guestsInGroup,
  maxSendMessage,
  messagePosting,
  openSendContent,
  reminderFromInvitation,
  replyHostIds,
  replyNames,
  sendAudience,
  sameSendContent,
  sendFromName,
  sendGroupLabel,
  sendKindLabel,
  sendStart,
  sendTimeProblem,
  sendWordFields,
  setGiftChoice,
  setReplyHost,
  setSendLine,
  showsSendLine,
  skippedLines,
  switchSendKind,
  type EventSendSummary,
  type SendContent,
  type SendGroup,
  type SendKind,
  type SendLine,
  type SendTo,
  type SendWordField,
} from "@/lib/event-sends";
import { recipientsLine } from "@/lib/recipients";
import { SEND_UNDO_SECONDS } from "@/lib/send-undo";
import type { EventGuest } from "@/lib/events";
import { namesList } from "@/lib/households";
import { sortTags, type GuestTag } from "@/lib/guest-tags";
import { sendToLabel } from "@/lib/message-timeline";
import type { SendSetup } from "@/lib/events-page-types";
import {
  cancelEventSend,
  deliverEventSend,
  saveReplyReminder,
  saveSendDraft,
  sendEventEmail,
  sendTestEmail,
} from "@/lib/actions/event-sends";
import { cx } from "@/lib/utils/cx";

type ActionResult = { error: string | null };

export interface SendActions {
  send: (
    eventId: string,
    input: {
      kind: SendKind;
      content: SendContent;
      guestIds: string[];
      to?: SendTo | null;
      sendAt?: string | null;
      draftId?: string | null;
    },
  ) => Promise<ActionResult & { sendId?: string; sendAt?: string; guests?: number; emails?: number }>;
  deliver: (
    eventId: string,
    sendId: string,
  ) => Promise<ActionResult & { sent?: number; emails?: number; waiting?: boolean; problem?: string | null }>;
  cancel: (eventId: string, sendId: string, opts?: { undo?: boolean }) => Promise<ActionResult>;
  saveDraft: (
    eventId: string,
    input: { draftId?: string | null; kind: SendKind; content: SendContent; guestIds: string[]; to?: SendTo | null },
  ) => Promise<ActionResult & { sendId?: string }>;
  /** Saves the reminder Regibee sends by itself. Null content goes back to the usual one. */
  saveReminder: (eventId: string, input: { days: number; content: SendContent | null }) => Promise<ActionResult>;
  sendTest: (eventId: string, input: { kind: SendKind; content: SendContent; to?: string }) => Promise<ActionResult & { to?: string }>;
}

const DEFAULT_ACTIONS: SendActions = {
  send: sendEventEmail,
  deliver: deliverEventSend,
  cancel: cancelEventSend,
  saveDraft: saveSendDraft,
  saveReminder: saveReplyReminder,
  sendTest: sendTestEmail,
};

// Reloading loses what closing the composer would have saved, so these say to copy it.
const RELOAD = "Copy any words you want to keep, then reload the page";

/** One kind of email in the composer. */
interface Written {
  content: SendContent;
  /** The content it opened with. */
  opened: SendContent;
  /** The draft it came from, which sending or saving replaces. */
  draftId: string | null;
}

/** What the composer opens with. */
export interface ComposerStart {
  kind: SendKind;
  /** The guests ticked when it opens. Empty to write the email first. */
  guestIds: string[];
  /** The group it goes to, instead of guests picked by name. */
  to?: SendTo | null;
  /** A draft's content, or the content to start from. */
  content?: SendContent | null;
  /** The draft or scheduled send being opened, which the send replaces. */
  draftId?: string | null;
  /** When the scheduled send being changed goes. */
  sendAt?: string | null;
  /** The day to suggest, as YYYY-MM-DD. Without it, the email goes now. */
  sendOn?: string | null;
  /** The reminder Regibee sends before the reply-by date, instead of a send of the host's. */
  automatic?: {
    /** The reply-by date. */
    rsvpBy: string;
    today: string;
    /** How many days before it goes now. */
    days: number;
    /** The host's own words for it, saved before. */
    content: unknown;
  } | null;
}

/** The days before the reply-by date the host can pick for the reminder. */
const REMINDER_DAYS = [1, 2, 3, 5, 7, 10, 14, 21, 30];

/** What "Send to" holds for guests picked by name. */
const PICKED = "picked";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("#", String(n)));

/** "3 invitations", "3 save the dates", "3 reminders" or "message to 3 guests", for the toasts. */
function kindCount(kind: SendKind, n: number): string {
  if (kind === "message") return `message to ${plural(n, "1 guest", "# guests")}`;
  if (kind === "save_the_date") return plural(n, "1 save the date", "# save the dates");
  if (kind === "reminder") return plural(n, "1 reminder", "# reminders");
  return plural(n, "1 invitation", "# invitations");
}

/**
 * Sends after the undo wait: a toast with Undo, then the delivery. It runs
 * outside the composer, so closing the dialog doesn't stop it. If the page
 * closes during the wait, the hourly job sends it later.
 */
export function startUndoableSend(opts: {
  eventId: string;
  sendId: string;
  kind: SendKind;
  guests: number;
  actions: Pick<SendActions, "deliver" | "cancel">;
  onDone: () => void;
}) {
  const { eventId, sendId, kind, guests, actions, onDone } = opts;
  let undone = false;
  const toastId = toast(guests === 0 ? "Posting…" : `Sending ${kindCount(kind, guests)}…`, {
    duration: SEND_UNDO_SECONDS * 1000,
    action: {
      label: "Undo",
      onClick: async () => {
        undone = true;
        clearTimeout(timer);
        // The send is saved and still goes out, so on an old page too the place
        // to look is Messages (the repeated words). The same goes for deliver below.
        const result = await answerFrom(
          actions.cancel(eventId, sendId, { undo: true }),
          "We couldn't undo that. Reload the page and look in Messages.",
          "We couldn't undo that. Reload the page and look in Messages.",
        );
        if (result.error) toast.error(result.error);
        else toast.success("Undone. Nothing was sent.");
        onDone();
      },
    },
  });
  const timer = setTimeout(async () => {
    if (undone) return;
    toast.dismiss(toastId);
    const result = await answerFrom(
      actions.deliver(eventId, sendId),
      "We couldn't check that it sent. Reload the page and look in Messages.",
      "We couldn't check that it sent. Reload the page and look in Messages.",
    );
    if (result.error) toast.error(result.error);
    else if (result.waiting) toast.success("It'll go out within the hour.");
    else if (result.problem) toast.error(result.problem);
    else if (guests === 0 && !result.sent) toast.success("Posted on the invitation");
    else toast.success(`Sent ${kindCount(kind, result.sent ?? 0)}`);
    onDone();
  }, SEND_UNDO_SECONDS * 1000 + 300);
}

/** Tomorrow's date where the host is, as YYYY-MM-DD, for the "Later" field. */
function tomorrow(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6).map((h) => ({
  value: String(h),
  label: `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`,
}));

/** A send's time as the "Later" fields hold it, in the host's own time zone. */
function dayAndHour(iso: string): { date: string; hour: string } {
  const at = new Date(iso);
  return {
    date: `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`,
    hour: String(Math.min(Math.max(at.getHours(), 6), 23)),
  };
}

/** The time the host picked, in their own time zone, as an ISO time. */
function laterTime(date: string, hour: string): string {
  const at = new Date(`${date}T${hour.padStart(2, "0")}:00:00`);
  return Number.isFinite(at.getTime()) ? at.toISOString() : "";
}

export function formatSendTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** What to send, most used first. The "New message" menu picks one before the composer opens. */
const KIND_OPTIONS: { value: SendKind; label: string }[] = [
  { value: "invitation", label: "Invitation" },
  { value: "reminder", label: "Reminder to reply" },
  { value: "message", label: "Message" },
  { value: "save_the_date", label: "Save the date" },
];

const POSTING_WORDS = {
  everyone: "It also shows on the invitation, for anyone with its link.",
  guests: "It also shows on these guests' own invitations.",
};

/** The groups a kind can go to. A reminder only makes sense for guests who haven't replied. */
function groupOptions(kind: SendKind, hasSignup: boolean, now: SendGroup | undefined): SendGroup[] {
  if (kind === "reminder") return ["pending"];
  const groups: SendGroup[] = Object.keys(MESSAGE_AUDIENCES) as MessageAudience[];
  return hasSignup || now === "no_signup" ? [...groups, "no_signup"] : groups;
}

/** The group a message or a reminder starts with: people going, or while nobody is, everyone who still might. */
export function defaultGroup(kind: SendKind, guests: readonly { rsvp_status: string }[]): SendTo | null {
  if (kind === "reminder") return { group: "pending", tagId: null };
  if (kind !== "message") return null;
  return { group: guests.some((g) => g.rsvp_status === "yes") ? "going" : "not_declined", tagId: null };
}

/** The reminder Regibee sends when the host hasn't changed it: the latest invitation's look, with the usual note. */
function usualReminder(sends: readonly EventSendSummary[], context: SendSetup["context"]): SendContent {
  const invitation = sends
    .filter((s) => s.kind === "invitation" && s.status === "sent" && !s.automatic)
    .reduce<EventSendSummary | null>((best, s) => (!best || (s.sentAt ?? "") > (best.sentAt ?? "") ? s : best), null);
  return openSendContent(invitation && reminderFromInvitation(invitation.content), "reminder", context);
}

export function EventSendComposer({
  open,
  onOpenChange,
  eventId,
  guests,
  setup,
  start,
  sends = [],
  messages,
  tags,
  signedUp,
  replyToEmail,
  actions: overrides,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  /** The event's guests, as the host's page has them. */
  guests: EventGuest[];
  setup: SendSetup;
  start: ComposerStart;
  /** Every send so far: what each guest has had, and the email as the host last left it (sendStart). */
  sends?: EventSendSummary[];
  /** The messages and change notices sent to guests, counted with them. */
  messages?: { guest_ids?: string[] | null }[];
  /** The event's guest tags, to filter by. */
  tags?: GuestTag[];
  /** The ids of the guests who signed up for something. Left out when the event has no sign-up sheet. */
  signedUp?: readonly string[];
  replyToEmail: string | null;
  actions?: Partial<SendActions>;
}) {
  const router = useRouter();
  const { automatic = null } = start;
  const actions = { ...DEFAULT_ACTIONS, ...overrides };
  const { context } = setup;
  const [kind, setKind] = useState<SendKind>(start.kind);
  // Each kind's email as it is now, and as it opened. Picking another kind
  // keeps this one's changes, and closing saves every kind that changed.
  const [written, setWritten] = useState<Partial<Record<SendKind, Written>>>(() => {
    if (automatic) {
      const content = automatic.content ? openSendContent(automatic.content, "reminder", context) : usualReminder(sends, context);
      return { reminder: { content, opened: content, draftId: null } };
    }
    const saved = sendStart(start.kind, sends, context);
    const content = start.content ? openSendContent(start.content, start.kind, context) : saved.content;
    return { [start.kind]: { content, opened: content, draftId: start.draftId ?? (start.content ? null : saved.draftId) } };
  });
  const { content, draftId } = written[kind]!;
  const setContent = (change: (c: SendContent) => SendContent) =>
    setWritten((all) => ({ ...all, [kind]: { ...all[kind]!, content: change(all[kind]!.content) } }));
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(start.guestIds));
  // A message or a reminder can go to a group, worked out when it goes.
  const [groups, setGroups] = useState<Partial<Record<SendKind, SendTo | null>>>({ [start.kind]: start.to ?? null });
  const to = groups[kind] ?? null;
  const setTo = (next: SendTo | null) => setGroups((all) => ({ ...all, [kind]: next }));
  const [days, setDays] = useState(automatic?.days ?? 0);
  // Choosing what else goes in a plain message.
  const [showLook, setShowLook] = useState(false);
  const [showWords, setShowWords] = useState(false);
  const planned = start.sendAt ? dayAndHour(start.sendAt) : null;
  const [when, setWhen] = useState<"now" | "later">(planned || start.sendOn ? "later" : "now");
  const [date, setDate] = useState(() => planned?.date ?? (start.sendOn && start.sendOn > tomorrow() ? start.sendOn : tomorrow()));
  const [hour, setHour] = useState(planned?.hour ?? "9");
  // A phone shows the form or the email; a wide screen shows both.
  const [view, setView] = useState<"edit" | "preview">("edit");
  // The list of guests is open, in the form's place.
  const [choosing, setChoosing] = useState(false);
  const changeGuests = useRef<HTMLButtonElement>(null);
  const wasChoosing = useRef(false);
  useEffect(() => {
    // Done goes away with the list, so the focus goes back to the button that opened it.
    if (wasChoosing.current && !choosing) changeGuests.current?.focus();
    wasChoosing.current = choosing;
  }, [choosing]);
  const [busy, setBusy] = useState<"send" | "draft" | "test" | null>(null);
  const [error, setError] = useState("");

  const set = <K extends keyof SendContent>(key: K, value: SendContent[K]) => setContent((c) => ({ ...c, [key]: value }));

  const setWord = (id: SendWordField["id"], value: string) =>
    setContent((c) => (id === "button" ? { ...c, button: value } : { ...c, words: { ...c.words, [id]: value } }));

  const setLine = (line: SendLine, on: boolean) => setContent((c) => setSendLine(c, line, on));

  const signedUpIds = useMemo(() => new Set(signedUp ?? []), [signedUp]);
  const inGroup = (group: SendTo) => guestsInGroup(group, guests, signedUpIds);
  const included = to ? inGroup(to) : guests.filter((g) => chosen.has(g.id));
  const audience = sendAudience(kind, included, undefined, guests);
  // One email per address. A guest with none, like a kid, is reached through
  // their family (familyEmails). An address the host isn't shown still counts.
  const countable = (list: EventGuest[]) => list.map((g) => (g.email_hidden && !g.email ? { ...g, email: "private" } : g));
  const emails = familyEmails(countable(audience.send), countable(guests)).length;
  const already =
    kind === "invitation"
      ? audience.send.filter((g) => g.invited_at).length
      : kind === "save_the_date"
        ? audience.send.filter((g) => g.save_the_date_at).length
        : kind === "reminder"
          ? audience.send.filter((g) => g.reminded_at).length
          : 0;
  const skipped = skippedLines(audience.skipped);
  const saveTheDate = kind === "save_the_date";
  const ownMessage = kind === "message";
  // Where a message shows besides the email. With nobody to email, it can
  // still be posted for guests the host texted the link.
  const posting = ownMessage ? messagePosting(to) : "nowhere";
  const posts = Boolean(to) && (posting === "everyone" || (posting === "guests" && included.length > 0));
  // With only a gift note, there's no list to link to or mention.
  const hasLists = setup.gifts.titles.length > 0;

  // Who a guest's reply reaches. The host's own account without a choice.
  const replyHosts = useMemo(() => setup.replyHosts ?? [], [setup]);
  const you = replyHosts.find((h) => h.isYou)?.id ?? "";
  const hostIds = replyHosts.map((h) => h.id);
  const replyIds = replyHostIds(content, you, hostIds);
  const replyTo =
    replyIds.length === 0
      ? "Replies won't reach any host."
      : !content.replyTo
        ? replyToEmail && `Replies go to ${replyToEmail}.`
        : `Replies go to ${namesList(replyHosts.filter((h) => replyIds.includes(h.id)).map((h) => (h.isYou ? "you" : h.name)))}.`;
  const names = useMemo(() => replyNames(content, you, replyHosts), [content, you, replyHosts]);

  // The email as the first guest it goes to gets it.
  const sample = audience.send[0] ?? included[0] ?? null;
  const html = useMemo(
    () =>
      eventInvitationHtml({
        guestName: sample?.name ?? "Guest",
        hostName: setup.hostName,
        event: setup.details,
        rsvpUrl: "#",
        giftsUrl: "#",
        send: {
          kind,
          // Cleaned the way the server does it, so this is the email that goes out.
          content: cleanSendContent(content, kind, setup.context),
          greeting: sample ? greetingName(sample.name) : "Alex",
          designUrl: setup.designUrl,
          gifts: setup.gifts,
          colors: setup.colors,
          replyNames: names,
        },
      }),
    [kind, content, sample, setup, names],
  );
  const subject = content.subject.trim() || defaultSendSubject(kind, setup.details.title);
  const fromName = sendFromName(content, setup.hostName);
  const wordFields = sendWordFields(kind, content, {
    hostName: setup.hostName,
    event: setup.details,
    gifts: setup.gifts,
    context,
    replyNames: names,
  });

  const hostedField = wordFields.find((field) => field.id === "hosted");

  const pickKind = (next: SendKind) => {
    if (!written[next]) {
      // One the host wrote before opens as they left it. A new one keeps this one's look, with its own words.
      const saved = sendStart(next, sends, context);
      // A message looks nothing like an invitation, so going to or from one keeps only who it's from.
      const fresh = saved.own
        ? saved.content
        : next === "message" || ownMessage
          ? { ...saved.content, from: content.from, replyTo: content.replyTo }
          : cleanSendContent(switchSendKind(content, saved.content), next, context);
      setWritten({ ...written, [next]: { content: fresh, opened: fresh, draftId: saved.draftId } });
    }
    if (!(next in groups)) setGroups({ ...groups, [next]: chosen.size > 0 ? null : defaultGroup(next, guests) });
    setChoosing(false);
    setKind(next);
  };

  const changed = (Object.keys(written) as SendKind[]).filter((k) => !sameSendContent(written[k]!.content, written[k]!.opened));

  /** Keeps the emails that changed, for the next time the composer opens. Returns an error to show, or null. */
  const keepChanges = async (kinds: SendKind[]): Promise<string | null> => {
    for (const k of kinds) {
      const result = await actions.saveDraft(eventId, {
        draftId: written[k]!.draftId,
        kind: k,
        content: written[k]!.content,
        // A draft the host opened keeps its guests, and so does a message,
        // which is a draft of its own. Otherwise it's the email alone, for
        // whoever they pick next.
        ...((start.draftId && k === start.kind) || k === "message"
          ? { guestIds: groups[k] ? [] : [...chosen], to: groups[k] ?? null }
          : { guestIds: [] }),
      });
      if (result.error) return result.error;
    }
    return null;
  };

  // Closing saves what the host changed. If that fails, the dialog stays open
  // and says so, and closing again leaves without it.
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState(replyToEmail ?? "");
  // Where the last test went. It stays on the page, unlike a toast, so the
  // host isn't left wondering whether it was sent.
  const [testedTo, setTestedTo] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const close = async () => {
    if ((changed.length === 0 && days === (automatic?.days ?? 0)) || leaving) {
      onOpenChange(false);
      return;
    }
    // These go by themselves, so closing doesn't change what goes out.
    if (automatic || start.sendAt) {
      setLeaving(true);
      setError("Your changes aren't saved. Close again to leave without them.");
      return;
    }
    setBusy("draft");
    setError("");
    const problem = await keepChanges(changed).catch(() => "Something went wrong.");
    setBusy(null);
    if (problem) {
      setLeaving(true);
      setError(`${problem} Your changes aren't saved. Close again to leave without them.`);
      return;
    }
    onOpenChange(false);
    toast.success("Your changes are saved for next time");
    router.refresh();
  };

  const usual = automatic ? usualReminder(sends, context) : defaultSendContent(kind, context);
  const startOver = () => {
    const before = content;
    setContent(() => usual);
    toast("Back to the usual email", { action: { label: "Undo", onClick: () => setContent(() => before) } });
  };

  const sendAt = when === "later" ? laterTime(date, hour) : null;
  const timeProblem = sendAt !== null ? sendTimeProblem(sendAt) : null;

  // The last look before it goes: who gets it, the subject and when.
  const [confirm, setConfirm] = useState<SendConfirm | null>(null);
  const askToSend = () => {
    if (timeProblem) {
      setError(timeProblem);
      return;
    }
    if (ownMessage && !content.message.trim()) {
      setError("Write your message.");
      setView("edit");
      return;
    }
    setError("");
    if (count === 0 && posts && !sendAt) {
      setConfirm(messageConfirm({ names: [], emails: 0, subject, everyone: posting === "everyone" }));
      return;
    }
    setConfirm(
      composerConfirm({
        group: to && groupName(to),
        kind: sendKindLabel(kind),
        names: audience.send.map((g) => g.name),
        subject,
        when: sendAt ? formatSendTime(sendAt) : null,
      }),
    );
  };

  const send = async () => {
    if (timeProblem) {
      setError(timeProblem);
      return;
    }
    setBusy("send");
    setError("");
    // It may have been saved before the answer was lost, and then it still goes out.
    const result = await answerFrom(
      actions.send(eventId, {
        kind,
        content,
        guestIds: to ? [] : included.map((g) => g.id),
        to,
        sendAt,
        draftId,
      }),
      `Something went wrong. ${RELOAD} and look in Messages before you send it again.`,
      SITE_UPDATED_COPY,
    );
    if (result.error || !result.sendId) {
      setBusy(null);
      setError(result.error ?? "Something went wrong. Try again.");
      return;
    }
    // Changes to another kind of email stay for next time too.
    await keepChanges(changed.filter((k) => k !== kind)).catch(() => null);
    setBusy(null);
    onOpenChange(false);
    // Now, not once it's sent: the next email starts from this one.
    router.refresh();
    if (sendAt) {
      toast.success(`Scheduled for ${formatSendTime(sendAt)}`);
      return;
    }
    startUndoableSend({
      eventId,
      sendId: result.sendId,
      kind,
      guests: result.guests ?? audience.send.length,
      actions,
      onDone: () => router.refresh(),
    });
  };

  const saveDraft = async () => {
    setBusy("draft");
    setError("");
    const result = await answerFrom(
      actions.saveDraft(eventId, {
        draftId,
        kind,
        content,
        guestIds: to ? [] : included.map((g) => g.id),
        to,
      }),
      `Your draft wasn't saved. ${RELOAD} and try again.`,
      SITE_UPDATED_COPY,
    );
    if (result.error) {
      setBusy(null);
      setError(result.error);
      return;
    }
    await keepChanges(changed.filter((k) => k !== kind)).catch(() => null);
    setBusy(null);
    onOpenChange(false);
    toast.success("Saved as a draft, in Messages");
    router.refresh();
  };

  const saveReminder = async () => {
    setBusy("send");
    setError("");
    const same = sameSendContent(content, usual);
    const result = await answerFrom(
      actions.saveReminder(eventId, { days, content: same ? null : content }),
      undefined,
      SITE_UPDATED_COPY,
    );
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    onOpenChange(false);
    toast.success("Reminder saved");
    router.refresh();
  };

  const sendTest = async () => {
    setBusy("test");
    setError("");
    setTestedTo(null);
    const result = await answerFrom(
      actions.sendTest(eventId, { kind, content, to: testTo.trim() }),
      `Something went wrong. ${RELOAD} and try again.`,
      SITE_UPDATED_COPY,
    );
    setBusy(null);
    if (result.error) setError(result.error);
    else setTestedTo(result.to ?? testTo.trim());
  };

  const count = audience.send.length;
  const groupName = (group: SendTo) => sendToLabel(group, tags?.find((t) => t.id === group.tagId)?.name);
  const sendLabel =
    when === "later"
      ? "Schedule"
      : count === 0 && posts
        ? "Post on the invitation"
        : `Send ${sendKindLabel(kind).toLowerCase()}${count > 0 ? ` to ${plural(count, "1 guest", "# guests")}` : ""}`;

  return (
    <ModalOverlay
      isOpen={open}
      isDismissable={false}
      onOpenChange={(next) => {
        // Escape. It closes the list of guests first.
        if (next || busy) return;
        if (choosing) setChoosing(false);
        else void close();
      }}
      className="fixed inset-0 z-50 bg-primary"
    >
      <Modal className="h-dvh w-full outline-hidden">
        <Dialog className="flex h-full flex-col outline-hidden">
          <header className="flex shrink-0 items-center gap-3 border-b border-secondary px-4 py-3 sm:px-6">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void close()}
              disabled={busy !== null}
              aria-label="Close"
              className="-ml-2"
            >
              <X aria-hidden="true" className="size-5" />
            </Button>
            <Heading slot="title" className="min-w-0 flex-1 truncate text-lg font-semibold text-primary">
              {automatic ? "Reminder to reply" : "Email guests"}
            </Heading>
            <Segmented
              label="Show"
              className="lg:hidden"
              value={view}
              onChange={setView}
              options={[
                { value: "edit", label: "Edit" },
                { value: "preview", label: "Preview" },
              ]}
            />
          </header>

          <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(26rem,34rem)_1fr]">
            {/* The choices, or the list of guests in their place */}
            <div className={cx("h-full min-h-0 lg:border-r lg:border-secondary", view === "preview" && "max-lg:hidden")}>
              {choosing && (
                <SendGuestPicker
                  kind={kind}
                  guests={guests}
                  sends={sends}
                  messages={messages}
                  tags={tags}
                  chosen={chosen}
                  onChange={setChosen}
                  onDone={() => setChoosing(false)}
                />
              )}
              <div className={cx("h-full overflow-y-auto overscroll-contain px-4 py-5 sm:px-6", choosing && "hidden")}>
                <div className="mx-auto flex max-w-xl flex-col gap-5">
                  {/* Picked before it opened, so it's one quiet row. */}
                  {!automatic && !start.sendAt && (
                    <SelectField
                      label="What to send"
                      value={kind}
                      onChange={(value) => pickKind(value as SendKind)}
                      options={KIND_OPTIONS}
                    />
                  )}
                  {kind === "reminder" && !automatic && setup.autoReminderOn && (
                    <p className="-mt-2 text-sm text-tertiary">
                      Regibee sends one like this on {setup.autoReminderOn} to guests who haven&apos;t replied.
                    </p>
                  )}

                  {automatic && (
                    <>
                      <div className="text-sm">
                        <p className="font-medium text-secondary">Send to</p>
                        <p className="mt-1 text-primary">Guests who haven&apos;t replied when it goes</p>
                      </div>
                      <SelectField
                        label="When"
                        value={String(days)}
                        onChange={(value) => setDays(Number(value))}
                        options={[...new Set([...REMINDER_DAYS, automatic.days])]
                          .sort((x, y) => x - y)
                          .map((n) => ({ n, day: addDays(automatic.rsvpBy, -n) }))
                          .filter(({ n, day }) => n === automatic.days || day > automatic.today)
                          .map(({ n, day }) => ({
                            value: String(n),
                            label: `${formatShortEventDate(day)}, ${plural(n, "the day", "# days")} before your reply-by date`,
                          }))}
                      />
                    </>
                  )}

                  {!automatic && (ownMessage || kind === "reminder") && guests.length > 0 && (
                    <div className="flex flex-col gap-3">
                      <div className={cx("grid gap-3", to && tags && tags.length > 0 && ownMessage && "sm:grid-cols-2")}>
                        <SelectField
                          label="Send to"
                          value={to?.group ?? PICKED}
                          onChange={(value) => setTo(value === PICKED ? null : { group: value as SendGroup, tagId: to?.tagId ?? null })}
                          options={[
                            ...groupOptions(kind, signedUp !== undefined, to?.group)
                              .map((group) => ({ group, size: inGroup({ group, tagId: to?.tagId ?? null }).length }))
                              // The waitlist only matters on an event with one.
                              .filter(({ group, size }) => group !== "waitlist" || size > 0 || to?.group === group)
                              .map(({ group, size }) => ({ value: group as string, label: `${sendGroupLabel(group)} · ${size}` })),
                            { value: PICKED, label: "Guests I pick" },
                          ]}
                        />
                        {to && tags && tags.length > 0 && ownMessage && (
                          <SelectField
                            label="Tag"
                            value={to.tagId ?? "any"}
                            onChange={(value) => setTo({ ...to, tagId: value === "any" ? null : value })}
                            options={[{ value: "any", label: "Any tag" }, ...sortTags(tags).map((t) => ({ value: t.id, label: t.name }))]}
                          />
                        )}
                      </div>
                      {(skipped.length > 0 || posting !== "nowhere") && to && (
                        <ul className="flex flex-col gap-0.5 text-sm text-tertiary">
                          {posting !== "nowhere" && <li>{POSTING_WORDS[posting]}</li>}
                          {skipped.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {guests.length > 0 && !to && !automatic && (
                    <SendGuestRow
                      buttonRef={changeGuests}
                      onOpen={() => setChoosing(true)}
                      title={
                        <>
                          To {plural(count, "1 guest", "# guests")}
                          {already > 0 && (
                            <span className="font-normal text-tertiary"> · {plural(already, "1 already got one", "# already got one")}</span>
                          )}
                        </>
                      }
                      names={count > 0 ? recipientsLine(audience.send.map((g) => g.name)) : null}
                      notes={posting === "guests" && count > 0 ? [POSTING_WORDS.guests, ...skipped] : skipped}
                    />
                  )}

                  {!automatic && (
                    <div className="flex flex-col gap-3">
                      <SegmentedControl
                        label="When"
                        value={when}
                        onChange={setWhen}
                        options={[
                          { value: "now", label: "Now" },
                          { value: "later", label: "Later" },
                        ]}
                      />
                      {when === "later" && (
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,8rem)] gap-3">
                          <Input label="Day" type="date" value={date} onChange={setDate} min={tomorrow()} />
                          <SelectField label="Time" value={hour} onChange={setHour} options={HOURS} />
                        </div>
                      )}
                      {when === "later" && <p className="text-sm text-tertiary">It goes out within the hour after.</p>}
                    </div>
                  )}

                  <Input
                    label="Subject"
                    value={content.subject}
                    onChange={(value) => set("subject", value)}
                    placeholder={defaultSendSubject(kind, setup.details.title)}
                    maxLength={MAX_SEND_SUBJECT_LENGTH}
                  />
                  <TextArea
                    label="Message"
                    value={content.message}
                    onChange={(value) => set("message", value)}
                    rows={ownMessage ? 6 : 4}
                    // Grows with the message, in browsers that can, so it doesn't scroll inside the form.
                    textAreaClassName="field-sizing-content min-h-30"
                    maxLength={maxSendMessage(kind)}
                    placeholder={ownMessage ? "Parking is behind the building. See you Saturday!" : undefined}
                  />

                  {/* A message is mostly its words, so the rest waits behind a button. */}
                  {ownMessage && (
                    <Button
                      type="button"
                      variant="ghost"
                      aria-expanded={showLook}
                      onClick={() => setShowLook(!showLook)}
                      className="-ml-3 self-start"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        Change the look and sender
                        <ChevronDown aria-hidden="true" className={cx("size-4 transition", showLook && "rotate-180")} />
                      </span>
                    </Button>
                  )}
                  {(!ownMessage || showLook) && (
                    <>
                        <SegmentedControl
                          label="Top of the email"
                          value={content.hero}
                          onChange={(hero) => set("hero", hero)}
                          options={[
                            { value: "design", label: "Your design" },
                            ...(context.hasPicture ? [{ value: "picture" as const, label: "Your picture" }] : []),
                            { value: "none", label: "None" },
                          ]}
                        />

                        <fieldset className="flex flex-col gap-2">
                          <legend className="mb-1 text-sm font-medium text-secondary">Show in the email</legend>
                          <Checkbox size="sm" label="Their first name" isSelected={content.greeting} onChange={(on) => set("greeting", on)} />
                          {hostedField && (hostedField.line || !hostedField.shown) && (
                            <Checkbox
                              size="sm"
                              label={`"${content.words.hosted || hostedField.placeholder || "Hosted by"}"`}
                              isSelected={hostedField.shown}
                              onChange={(on) => setLine("hosted", on)}
                            />
                          )}
                          <Checkbox size="sm" label="Date, time and place" isSelected={content.details} onChange={(on) => set("details", on)} />
                          {context.hasReplyBy && !saveTheDate && (
                            <Checkbox
                              size="sm"
                              label={`"Please reply by ${setup.details.rsvpBy ?? ""}"`}
                              isSelected={content.replyBy}
                              onChange={(on) => set("replyBy", on)}
                            />
                          )}
                          {context.hasGifts && !hasLists && !saveTheDate && (
                            <Checkbox size="sm" label="Note about gifts" isSelected={content.gifts} onChange={(on) => set("gifts", on)} />
                          )}
                          {setup.details.signup && !saveTheDate && (
                            <Checkbox
                              size="sm"
                              label="Sign-ups"
                              isSelected={showsSendLine(content, "signup")}
                              onChange={(on) => setLine("signup", on)}
                            />
                          )}
                          {setup.details.exchange && !saveTheDate && (
                            <Checkbox
                              size="sm"
                              label="Gift exchange"
                              isSelected={showsSendLine(content, "exchange")}
                              onChange={(on) => setLine("exchange", on)}
                            />
                          )}
                          <Checkbox
                            size="sm"
                            label="Last line, about the link and replies"
                            isSelected={showsSendLine(content, "footer")}
                            onChange={(on) => setLine("footer", on)}
                          />
                        </fieldset>

                        {context.hasGifts && hasLists && !saveTheDate && (
                          <SegmentedControl
                            label="Gift lists"
                            value={giftChoice(content)}
                            onChange={(choice) => setContent((c) => setGiftChoice(c, choice))}
                            options={GIFT_CHOICES}
                          />
                        )}

                        <div className="rounded-xl border border-secondary p-3 text-sm">
                          <button
                            type="button"
                            onClick={() => setShowWords(!showWords)}
                            aria-expanded={showWords}
                            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left font-medium text-primary max-sm:min-h-11"
                          >
                            Change other words
                            <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 transition", showWords && "rotate-180")} />
                          </button>
                          {showWords && (
                            <div className="mt-3 flex flex-col gap-4">
                              {wordFields.map((field) => {
                                const Field = field.id === "closing" || field.id === "footer" ? TextArea : Input;
                                const { line } = field;
                                return (
                                  <div key={field.id} className="relative">
                                    {field.shown ? (
                                      <Field
                                        label={field.label}
                                        value={field.id === "button" ? content.button : content.words[field.id]}
                                        onChange={(value: string) => setWord(field.id, value)}
                                        placeholder={field.placeholder}
                                        maxLength={field.maxLength}
                                        hint={field.hint}
                                      />
                                    ) : (
                                      <p className="pr-20 text-tertiary">
                                        <span className="font-medium text-secondary">{field.label}</span> · Not in the email
                                      </p>
                                    )}
                                    {/* The same button both ways, so it keeps the focus. */}
                                    {line && (
                                      <button
                                        type="button"
                                        onClick={() => setLine(line, !field.shown)}
                                        aria-label={`${field.shown ? "Leave out" : "Add"}: ${field.label}`}
                                        className="absolute -top-1 right-0 cursor-pointer rounded py-1 font-semibold text-brand-secondary underline-offset-2 outline-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                                      >
                                        {field.shown ? "Leave out" : "Add"}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <Input
                          label="From"
                          value={content.from}
                          onChange={(value) => set("from", value)}
                          placeholder={setup.hostName}
                          hint={`Guests see "${fromName} via Regibee".`}
                          maxLength={MAX_SEND_FROM_LENGTH}
                        />
                        {replyHosts.length > 0 && (
                          <fieldset className="flex flex-col gap-2">
                            <legend className="mb-1 text-sm font-medium text-secondary">Guests can reply to</legend>
                            {replyHosts.map((host) => (
                              <Checkbox
                                key={host.id}
                                size="sm"
                                label={host.isYou ? "You" : host.name}
                                isSelected={replyIds.includes(host.id)}
                                onChange={(on) => setContent((c) => setReplyHost(c, host.id, on, you, hostIds))}
                              />
                            ))}
                            <p className="text-sm text-tertiary">
                              {replyIds.length === 0 ? "Replies won't reach any host." : "A guest who replies sees the email address."}
                            </p>
                          </fieldset>
                        )}
                    </>
                  )}

                  {!sameSendContent(content, usual) && (
                    <Button variant="ghost" onClick={startOver} disabled={busy !== null} className="self-start">
                      Start over
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* The email as a guest gets it */}
            <div className={cx("flex h-full min-h-0 flex-col bg-secondary px-4 py-5 sm:px-8", view === "edit" && "max-lg:hidden")}>
              <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
                <EmailPane email={{ subject, html, from: `${fromName} via Regibee`, to: sample?.name }} fill />
              </div>
            </div>
          </div>

          {/* On a phone the list of guests takes this room, until Done. An error still shows. */}
          <footer
            className={cx(
              "flex shrink-0 flex-col gap-3 border-t border-secondary px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6",
              choosing && view === "edit" && !error && "max-lg:hidden",
            )}
          >
            {testing && (
              <form
                className="flex flex-wrap items-end gap-x-2 sm:ml-auto sm:w-96"
                onSubmit={(event) => {
                  event.preventDefault();
                  void sendTest();
                }}
              >
                <Input
                  label="Send a test to"
                  type="email"
                  value={testTo}
                  onChange={setTestTo}
                  placeholder={replyToEmail ?? "name@example.com"}
                  autoFocus
                  // Selected, so typing another address replaces the host's own.
                  onFocus={(e) => (e.target as HTMLInputElement).select()}
                  className="flex-1"
                />
                <Button type="submit" disabled={busy !== null}>
                  {busy === "test" ? "Sending…" : "Send test"}
                </Button>
                {/* Always on the page, so a screen reader reads the words when they come. */}
                <div role="status" className="w-full text-sm text-secondary">
                  {testedTo && (
                    <p className="mt-2 flex items-start gap-1.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-success-primary" aria-hidden="true" />
                      <span className="min-w-0 break-words">
                        <span className="font-medium text-primary">{`Sent a test to ${testedTo}`}</span>. If you don&apos;t see
                        it soon, check spam.
                      </span>
                    </p>
                  )}
                </div>
              </form>
            )}
            {error && (
              <p role="alert" className="text-sm text-error-primary sm:text-right">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 max-sm:[&>button]:flex-1 lg:flex-nowrap">
              {/* A phone has no room for it here. The form says most of it. */}
              <p className="w-full text-sm text-tertiary max-sm:hidden lg:w-auto lg:flex-1">
                {!automatic && (
                  <>
                    {count === 0 ? "No one gets" : plural(count, "1 guest gets", "# guests get")} this
                    {count === 0 ? " yet" : ""}
                    {emails !== count ? ` (${plural(emails, "1 email", "# emails")})` : ""}.{" "}
                  </>
                )}
                {replyTo}
              </p>
              <Button variant="outline" aria-expanded={testing} onClick={() => setTesting(!testing)} disabled={busy !== null}>
                Send a test
              </Button>
              {/* A scheduled send goes back to being a draft from its "…" menu. */}
              {!automatic && !start.sendAt && (
                <Button variant="outline" onClick={saveDraft} disabled={busy !== null}>
                  {busy === "draft" ? "Saving…" : "Save draft"}
                </Button>
              )}
              {automatic ? (
                <Button onClick={saveReminder} disabled={busy !== null} className="max-sm:basis-full">
                  {busy === "send" ? "Saving…" : "Save"}
                </Button>
              ) : (
                <Button
                  onClick={askToSend}
                  // A group can fill up before a scheduled one goes.
                  disabled={busy !== null || (count === 0 && !posts && !(to && when === "later"))}
                  className="max-sm:basis-full"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {busy === "send" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : when === "later" ? (
                      <CalendarClock className="size-4" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    {sendLabel}
                  </span>
                </Button>
              )}
            </div>
          </footer>
        </Dialog>
      </Modal>
      <SendConfirmDialog
        confirm={confirm}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          // The question closes before the composer can, so focus goes back
          // to the button that opened the composer (CONFIRM_CLOSE_MS).
          setConfirm(null);
          setBusy("send");
          setTimeout(() => void send(), CONFIRM_CLOSE_MS);
        }}
      />
    </ModalOverlay>
  );
}
