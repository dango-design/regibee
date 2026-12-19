"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock,
  Eye,
  EyeOff,
  Gift,
  Link2,
  Mail,
  MailCheck,
  MessageSquareText,
  Pencil,
  Reply,
  Send,
  Trash2,
  TriangleAlert,
  UserPen,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SelectField } from "@/components/base/select/select-field";
import { SegmentedControl } from "@/components/segmented-control";
import { DIALOG_FOOTER_MENU, RowActionsMenu } from "@/components/row-actions-menu";
import { ReadOnly } from "@/components/read-only";
import { GuestHistory } from "@/components/guest-history";
import { emailFromMessage, emailFromSend, type SentEmailContext } from "@/components/sent-email";
import { SentEmailDialog, type SentEmail } from "@/components/sent-email-dialog";
import { GuestFamilyCard } from "@/components/guest-family-card";
import { GuestTagChip, GuestTagsField } from "@/components/guest-tags";
import { membersToSend, type MemberDraft } from "@/components/household-members-editor";
import type { GuestManagerActions } from "@/components/event-guest-manager";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";
import {
  guestPartyLimitOptions,
  hostRsvpChoices,
  RSVP_LABELS,
  type EventGuest,
  type RsvpStatus,
} from "@/lib/events";
import {
  cleanHouseholdName,
  defaultHouseholdName,
  familyLimitOptions,
  familyOf,
  firstName,
  householdName,
} from "@/lib/households";
import { MAX_PARTY_SIZE_LIMIT } from "@/lib/party-limits";
import { isRequest } from "@/lib/event-rsvp-rules";
import { canEmail } from "@/lib/guest-emails";
import { bounceNote } from "@/lib/email-bounces";
import { EMAIL_OPEN_HINT, seenState } from "@/lib/guest-opens";
import {
  answerCounts,
  contactParts,
  detailTimeline,
  familyDetails,
  familyRepliedAt,
  replyLine,
  type DetailFact,
  type DetailStep,
  type PersonFacts,
  type StepIcon,
} from "@/lib/guest-details";
import { guestGiftDetail, guestGiftTitle, hiddenGiftsText, type GuestGift, type GuestGiftsInfo } from "@/lib/guest-gifts";
import { MESSAGE_SOURCE_LABELS, type GuestMessage } from "@/lib/guest-messages";
import { INVITE_METHODS, readInviteMethod, type EventSendSummary } from "@/lib/event-sends";
import type { EventMessage } from "@/lib/event-updates";
import { emailsToGuest } from "@/lib/guest-sent-emails";
import { replacedReply, setByHost, setByText } from "@/lib/rsvp-changes";
import { editedPhone, formatPhone, smsLink, smsPlatform, textInviteMessage } from "@/lib/text-invites";
import { RSVP_STATUS_STYLES } from "@/lib/rsvp-status-styles";
import { initialsFor } from "@/lib/initials";
import type { RsvpQuestion } from "@/lib/rsvp-questions";
import type { GuestTag } from "@/lib/guest-tags";
import { cx } from "@/lib/utils/cx";

// A guest's details on the host's Guests tab. Clicking a guest shows what
// there is to know at a glance, and nothing in it changes anything by
// accident: changing details or an RSVP waits behind Edit.
//
// - A guest in a family opens the whole family. What belongs to the whole
//   family (an answer asked once per RSVP, the sign-up, the message) shows
//   once at the top, and each person's own answers, reply and gifts on their
//   row (src/lib/guest-details.ts). The guest who was clicked is highlighted,
//   and any person opens in place for their contact details, actions, gifts
//   and timeline.
// - A guest on their own shows all of that straight away.
// - Edit opens the guest's form, and Edit family the family's. Both go back
//   to the details on Cancel or Save. The RSVP is a closed row in the form
//   until the host opens it. Changing one is rare, so nothing in the details
//   offers it.

type View = { kind: "look" } | { kind: "guest"; id: string } | { kind: "family" };

/** The emails that went to the event's guests, and what drawing one again takes (src/components/sent-email.ts). */
export interface GuestSentEmails {
  sends: EventSendSummary[];
  messages: EventMessage[];
  context: SentEmailContext;
}

export interface GuestDetailsDialogProps {
  guest: EventGuest;
  /** Every guest, for the guest's family. */
  everyone: EventGuest[];
  questions: RsvpQuestion[];
  /** What each guest signed up for, by guest id. */
  signups?: Record<string, string[]>;
  /** What can be said about gifts, or null when the host sees none (src/lib/guest-gifts.ts). */
  giftsInfo: GuestGiftsInfo | null;
  tags: GuestTag[];
  askKids: boolean;
  eventId: string;
  maxPartySize: number;
  linkFor: (guest: EventGuest) => string;
  eventTitle: string;
  hostedBy: string | null;
  actions: GuestManagerActions;
  /** The support team's copy: everything shows as the host sees it, and nothing can change. */
  onlyLook?: boolean;
  /** With it, the timeline has each email the guest got, and opens it. The demo has none. */
  sentEmails?: GuestSentEmails;
  onClose: () => void;
  onSaved: () => void;
  /** Emails one guest. */
  onMessage?: (guest: EventGuest) => void;
  /** Sends a guest their invitation, or opens the composer for it. */
  onInvite?: (guest: EventGuest) => void;
}

export function GuestDetailsDialog(props: GuestDetailsDialogProps) {
  const { guest, everyone, onlyLook = false, onClose } = props;
  const [view, setView] = useState<View>({ kind: "look" });
  const family = guest.household_id ? familyOf(guest, everyone) : [guest];
  const inAFamily = family.length >= 2;
  // A family that was taken apart has nothing left to edit as a family.
  const shown: View = view.kind === "family" && !inAFamily ? { kind: "look" } : view;
  const editing = shown.kind === "guest" ? (everyone.find((g) => g.id === shown.id) ?? null) : null;

  // The view changes in place, so focus goes to the top of the new one.
  const top = useRef<HTMLDivElement>(null);
  const viewKey = shown.kind === "guest" ? `guest-${shown.id}` : shown.kind;
  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    top.current?.focus();
  }, [viewKey]);

  const back = () => setView({ kind: "look" });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={cx("sm:max-w-lg", onlyLook && "ph-no-capture")}>
        <div ref={top} tabIndex={-1} className="flex min-w-0 flex-col gap-5 outline-none">
          {shown.kind === "guest" && editing ? (
            <GuestEditForm key={editing.id} {...props} guest={editing} family={editing.household_id ? familyOf(editing, everyone) : [editing]} onBack={back} />
          ) : shown.kind === "family" ? (
            <FamilyEditForm {...props} family={family} onBack={back} />
          ) : inAFamily ? (
            <FamilyLook {...props} family={family} onEdit={(id) => setView({ kind: "guest", id })} onEditFamily={() => setView({ kind: "family" })} />
          ) : (
            <GuestLook {...props} onEdit={() => setView({ kind: "guest", id: guest.id })} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Looking ──────────────────────────────────────────────────

function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function longDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function fullTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

/** The reader's calendar day, to tell whether two replies came the same day. */
function dayKey(iso: string): string {
  return new Date(iso).toDateString();
}

function Avatar({ guest, size = "sm", current = false }: { guest: EventGuest; size?: "sm" | "lg"; current?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex shrink-0 items-center justify-center rounded-full font-semibold",
        size === "lg" ? "size-11 text-base" : "size-7 text-xs",
        guest.unnamed
          ? "border border-dashed border-primary text-quaternary"
          : current
            ? "bg-brand-primary text-brand-secondary"
            : "bg-secondary text-secondary",
      )}
    >
      {guest.unnamed ? "?" : initialsFor(guest.name)}
    </span>
  );
}

function RsvpPill({ status }: { status: RsvpStatus }) {
  return (
    <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", RSVP_STATUS_STYLES[status])}>
      {RSVP_LABELS[status]}
    </span>
  );
}

function ChildChip() {
  return <span className="shrink-0 rounded-full bg-secondary px-1.5 text-xs font-medium text-tertiary">Child</span>;
}

/**
 * The guest's email, phone and profile. Kept out of session recordings:
 * they were typed into fields before, which recordings never show
 * (.claude/rules/analytics.md).
 */
function Contact({ guest, everyone, onlyLook }: { guest: EventGuest; everyone: EventGuest[]; onlyLook: boolean }) {
  const parts = contactParts(guest, everyone);
  return (
    <div className="ph-no-capture flex min-w-0 flex-wrap gap-x-3.5 gap-y-0.5 text-sm text-tertiary">
      {parts.map((part, i) => (
        <span key={i} className="min-w-0 break-all">
          {part}
        </span>
      ))}
      {/* A guest with an account this host may be shown (src/lib/guest-follow-rules.ts). It opens a new tab. */}
      {guest.follow && !onlyLook && (
        <Link href={guest.follow.path} target="_blank" className="font-medium text-brand-tertiary hover:underline">
          See profile<span className="sr-only"> of {guest.name} (opens a new tab)</span>
        </Link>
      )}
    </div>
  );
}

function useCopy(text: string) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };
  return { copied, copy };
}

/**
 * What a host does with one guest: copy or text their link, email them,
 * send their invitation, and Edit. Sending again is rare, so it waits in "…".
 */
function GuestActions({
  guest,
  props,
  withCopy,
  withMenu,
  editLabel,
  onEdit,
}: {
  guest: EventGuest;
  props: GuestDetailsDialogProps;
  withCopy: boolean;
  /** "…" with Send invitation again. A guest on their own has it in the header, where there's room. */
  withMenu: boolean;
  editLabel: string;
  onEdit: () => void;
}) {
  const { eventId, eventTitle, hostedBy, actions, onSaved, onMessage, onInvite, linkFor } = props;
  const link = linkFor(guest);
  const { copied, copy } = useCopy(link);
  // After "Text it" opened Messages for a guest not invited yet: ask whether it went.
  const [askTexted, setAskTexted] = useState(false);
  const [error, setError] = useState("");
  const emailable = canEmail(guest) && !guest.email_stopped;
  const byHand = readInviteMethod(guest.invite_method);
  const canInvite = emailable && !byHand && Boolean(onInvite);
  const textHref = smsLink(
    guest.phone ?? null,
    textInviteMessage({ eventTitle, hostName: hostedBy, url: link }),
    smsPlatform(typeof navigator !== "undefined" ? navigator.userAgent : ""),
  );
  // Regibee can't tell whether the text went, so the guest counts as invited
  // only once the host says they sent it.
  const markTexted = async () => {
    const result = await answerFrom(actions.markTexted(eventId, guest.id));
    setAskTexted(false);
    if (result.error) setError(result.error);
    else onSaved();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {canInvite && !guest.invited_at && guest.rsvp_status === "pending" && (
          <Button size="sm" onClick={() => onInvite?.(guest)}>
            <span className="inline-flex items-center gap-1.5">
              <Send className="size-4" aria-hidden />
              Send invitation
            </span>
          </Button>
        )}
        {withCopy && (
          <Button variant="outline" size="sm" onClick={copy}>
            <span className="inline-flex items-center gap-1.5">
              {copied ? <Check className="size-4 text-fg-success-primary" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
              {copied ? "Copied" : "Copy link"}
            </span>
          </Button>
        )}
        {/* This click is how the dialog knows to ask whether the text went. */}
        <a
          href={textHref}
          onClick={() => !guest.invited_at && setAskTexted(true)}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <span className="inline-flex items-center gap-1.5">
            <MessageSquareText className="size-4" aria-hidden />
            Text it
          </span>
        </a>
        {emailable && onMessage && (
          <Button variant="outline" size="sm" onClick={() => onMessage(guest)}>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="size-4" aria-hidden />
              Message
            </span>
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={onEdit}>
          <span className="inline-flex items-center gap-1.5">
            <Pencil className="size-4" aria-hidden />
            {editLabel}
          </span>
        </Button>
        {withMenu && <InviteAgainMenu guest={guest} props={props} />}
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
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
    </div>
  );
}

/** "…" with Send invitation again, for a guest who has their invitation. Sending again is rare. */
function InviteAgainMenu({ guest, props, className }: { guest: EventGuest; props: GuestDetailsDialogProps; className?: string }) {
  const { onInvite } = props;
  const canSend = canEmail(guest) && !guest.email_stopped && !readInviteMethod(guest.invite_method) && Boolean(guest.invited_at);
  if (!canSend || !onInvite) return null;
  return (
    <RowActionsMenu
      label={`More for ${guest.name}`}
      actions={[{ id: "send", label: "Send invitation again", icon: Send }]}
      onAction={() => onInvite(guest)}
      className={cx("size-9 max-sm:size-11", className)}
    />
  );
}

function BounceAlert({ guest, onFix, onlyLook }: { guest: EventGuest; onFix: () => void; onlyLook: boolean }) {
  const note = bounceNote(guest);
  // ReadOnly goes inside: around nothing, its empty box would double the gap in the support view.
  if (!note) return null;
  return (
    <ReadOnly
      on={onlyLook}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-error_subtle bg-error-primary px-3 py-2.5"
    >
      <p className="flex min-w-48 flex-1 items-start gap-2 text-sm text-error-primary">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        {note}
      </p>
      <Button variant="outline" size="sm" onClick={onFix}>
        Fix email
      </Button>
    </ReadOnly>
  );
}

function Facts({ facts }: { facts: DetailFact[] }) {
  if (facts.length === 0) return null;
  return (
    <dl className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
      {facts.map((fact) => (
        <div key={fact.label} className="contents">
          <dt className="text-tertiary">{fact.label}</dt>
          <dd className="text-primary">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function MessageLine({ message, by }: { message: GuestMessage; by?: string | null }) {
  const where = MESSAGE_SOURCE_LABELS[message.from];
  return (
    <p className="text-sm whitespace-pre-line text-primary">
      “{message.text}” <span className="text-tertiary">{by ? `${firstName(by)} · ${where}` : where}</span>
    </p>
  );
}

const STEP_ICONS: Record<StepIcon, LucideIcon> = {
  reply: Reply,
  host: UserPen,
  bounce: TriangleAlert,
  gift: Gift,
  email: Mail,
  reminder: Bell,
  sent: Send,
  delivered: MailCheck,
  seen: Eye,
};

/** An answer takes its RSVP's color, and "Can't go" a grey that shows on the dialog. */
function answerColor(status: RsvpStatus): string {
  return status === "no" || status === "declined" ? "bg-tertiary text-secondary" : RSVP_STATUS_STYLES[status];
}

function stepColor(step: DetailStep, guest: EventGuest): string {
  if (step.kind === "reply" || step.kind === "host") return answerColor((step.status as RsvpStatus | undefined) ?? guest.rsvp_status);
  if (step.kind === "bounce") return "bg-error-primary text-error-primary";
  return "bg-brand-primary text-brand-secondary";
}

/**
 * Everything that happened with the guest, newest first, with their gifts. An
 * email opens as they got it.
 */
function Timeline({
  guest,
  gifts,
  everyone,
  sentEmails,
}: {
  guest: EventGuest;
  gifts: GuestGift[];
  everyone: EventGuest[];
  sentEmails?: GuestSentEmails;
}) {
  const [viewing, setViewing] = useState<SentEmail | null>(null);
  const emails = sentEmails ? emailsToGuest(guest, everyone, sentEmails.sends, sentEmails.messages) : [];
  const steps = detailTimeline(guest, gifts, RSVP_LABELS, emails);
  if (steps.length === 0) return null;
  const openerFor = (step: DetailStep) => {
    if (!step.email || !sentEmails) return null;
    const { sends, messages, context } = sentEmails;
    const { type, id } = step.email;
    if (type === "message") {
      const message = messages.find((m) => m.id === id);
      return message ? () => setViewing(emailFromMessage(context, message, guest)) : null;
    }
    const send = sends.find((s) => s.id === id);
    if (!send || !context.setup) return null;
    return () => setViewing(emailFromSend(context, send, messages.find((m) => m.send_id === id) ?? null, guest));
  };
  const rows = steps.map((step) => ({ step, onOpen: openerFor(step) }));
  const anyOpens = rows.some((row) => row.onOpen);
  return (
    <section aria-label="Timeline" className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-primary">Timeline</h3>
      <ol className="flex flex-col">
        {rows.map(({ step, onOpen }) => (
          <TimelineRow key={step.key} step={step} color={stepColor(step, guest)} onOpen={onOpen} arrowRoom={anyOpens} />
        ))}
      </ol>
      {seenState(guest) === "email_opened" && <p className="text-xs text-tertiary">{EMAIL_OPEN_HINT}</p>}
      <SentEmailDialog email={viewing} onClose={() => setViewing(null)} />
    </section>
  );
}

/** One step. An email says how it went under its name, and is a button that opens it. */
function TimelineRow({
  step,
  color,
  onOpen,
  arrowRoom,
}: {
  step: DetailStep;
  color: string;
  onOpen: (() => void) | null;
  /** Another row opens, so this one leaves room for its arrow and the dates line up. */
  arrowRoom: boolean;
}) {
  const Icon = STEP_ICONS[step.icon];
  const { result } = step;
  const row = (
    <>
      <span aria-hidden="true" className={cx("flex size-7 shrink-0 items-center justify-center rounded-full", color)}>
        <Icon className="size-3.5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cx(
            step.kind === "bounce" ? "font-semibold text-error-primary" : step.kind === "reply" || step.kind === "host" ? "font-semibold text-primary" : "font-medium text-primary",
            onOpen && "group-hover:underline",
          )}
        >
          {step.label}
        </span>
        {result && (
          <span className={cx("text-[13px] leading-4.5", result.error ? "font-medium text-error-primary" : "text-tertiary")}>
            {result.text}
            {result.at && shortDay(result.at) !== shortDay(step.at) && ` ${shortDay(result.at)}`}
          </span>
        )}
        {onOpen && <span className="sr-only">. See the email</span>}
      </span>
      <time dateTime={step.at} title={fullTime(step.at)} className="shrink-0 text-[13px] text-tertiary">
        {shortDay(step.at)}
      </time>
      {arrowRoom && (
        <span aria-hidden="true" className="flex w-4 shrink-0 justify-center text-fg-quaternary">
          {onOpen && <ChevronRight className="size-4" />}
        </span>
      )}
    </>
  );
  if (!onOpen) return <li className="flex min-h-10 items-center gap-3 py-1 text-sm">{row}</li>;
  return (
    <li className="text-sm">
      <button
        type="button"
        onClick={onOpen}
        className="group flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-md py-1 text-left outline-focus-ring focus-visible:outline-2"
      >
        {row}
      </button>
    </li>
  );
}

/**
 * What the guest gave. A hidden gift never shows, and the note about hidden
 * gifts is the same for every guest, so it gives nothing away
 * (src/lib/guest-gifts.ts).
 */
function Gifts({ guest, info }: { guest: EventGuest; info: GuestGiftsInfo | null }) {
  if (!info) return null;
  const gifts = guest.gifts ?? [];
  const empty = gifts.length === 0;
  if (empty && !info.hidden && !info.complete) return null;
  return (
    <section aria-label="Gifts" className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-primary">Gifts</h3>
      {gifts.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {gifts.map((gift) => (
            <li key={gift.id} className="flex items-center gap-3">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-primary text-fg-brand-primary">
                <Gift className="size-4.5" />
              </span>
              <span className="flex min-w-0 flex-col text-sm">
                <span className="font-medium text-primary">{guestGiftTitle(gift)}</span>
                <span className="text-tertiary">{guestGiftDetail(gift, shortDay(gift.at))}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {info.hidden ? (
        <p className="flex items-center gap-2 text-sm text-tertiary">
          <EyeOff className="size-4 shrink-0 text-fg-quaternary" aria-hidden />
          {hiddenGiftsText(info)}
        </p>
      ) : (
        empty && <p className="text-sm text-tertiary">None in their name yet</p>
      )}
    </section>
  );
}

const ANSWER_ICONS: Record<RsvpStatus, LucideIcon> = {
  yes: Check,
  maybe: CircleHelp,
  no: X,
  pending: Clock,
  waitlist: Clock,
  requested: Clock,
  declined: X,
};

/**
 * The guest's answer, whose it is and when, with their own reply under it
 * when a host's answer took its place. What they said with it comes last.
 */
function AnswerPanel({ guest, everyone, own }: { guest: EventGuest; everyone: EventGuest[]; own?: PersonFacts }) {
  const reply = replyLine(guest, everyone, { day: longDay, shortDay });
  const replaced = replacedReply(guest);
  const Icon = ANSWER_ICONS[guest.rsvp_status];
  const facts = own?.facts ?? [];
  return (
    <section aria-label="RSVP" className="flex flex-col divide-y divide-secondary rounded-xl border border-secondary px-4">
      <div className="flex items-center gap-3 py-3.5">
        <span aria-hidden="true" className={cx("flex size-10 shrink-0 items-center justify-center rounded-full", answerColor(guest.rsvp_status))}>
          <Icon className="size-5" strokeWidth={2.4} />
        </span>
        <div className="min-w-0">
          <p className="text-lg leading-6 font-semibold text-primary">{RSVP_LABELS[guest.rsvp_status]}</p>
          <p className={cx("text-sm", reply.error ? "font-medium text-error-primary" : "text-tertiary")}>{reply.text}</p>
        </div>
      </div>
      {replaced && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 py-3 text-sm text-secondary">
          <Reply className="size-4 shrink-0 text-fg-quaternary" aria-hidden />
          {guest.unnamed ? "They" : firstName(guest.name)} replied <RsvpPill status={replaced.status as RsvpStatus} />
          <span className="text-tertiary">{longDay(replaced.at)}</span>
        </p>
      )}
      {(facts.length > 0 || own?.message) && (
        <div className="flex flex-col gap-3 py-3">
          <Facts facts={facts} />
          {own?.message && <MessageLine message={own.message} />}
        </div>
      )}
    </section>
  );
}

function GuestLook(props: GuestDetailsDialogProps & { onEdit: () => void }) {
  const { guest, everyone, questions, signups, giftsInfo, tags, onlyLook = false, onEdit } = props;
  const own = familyDetails([guest], questions, signups).own.get(guest.id);
  const guestTags = tags.filter((t) => guest.tag_ids?.includes(t.id));
  return (
    <>
      <DialogHeader className="flex-row items-start gap-3 pr-20 text-left">
        <Avatar guest={guest} size="lg" current />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <DialogTitle className={cx("font-display text-xl leading-7", guest.unnamed && "italic")}>{guest.name}</DialogTitle>
            {guest.is_kid && <ChildChip />}
            {guestTags.map((tag) => (
              <GuestTagChip key={tag.id} name={tag.name} />
            ))}
          </div>
          <Contact guest={guest} everyone={everyone} onlyLook={onlyLook} />
        </div>
        {/* Beside the close button. */}
        <ReadOnly on={onlyLook} className="absolute top-3 right-12">
          <InviteAgainMenu guest={guest} props={props} className="size-8 max-sm:size-11" />
        </ReadOnly>
      </DialogHeader>
      <AnswerPanel guest={guest} everyone={everyone} own={own} />
      <BounceAlert guest={guest} onFix={onEdit} onlyLook={onlyLook} />
      <ReadOnly on={onlyLook}>
        <GuestActions guest={guest} props={props} withCopy withMenu={false} editLabel="Edit" onEdit={onEdit} />
      </ReadOnly>
      <Timeline guest={guest} gifts={guest.gifts ?? []} everyone={everyone} sentEmails={props.sentEmails} />
      <Gifts guest={guest} info={giftsInfo} />
      <GuestHistory entries={guest.other_events ?? []} />
    </>
  );
}

function FamilyLook(
  props: GuestDetailsDialogProps & { family: EventGuest[]; onEdit: (id: string) => void; onEditFamily: () => void },
) {
  const { guest, family, questions, signups, onlyLook = false, onEditFamily } = props;
  const details = familyDetails(family, questions, signups);
  const repliedAt = familyRepliedAt(family, dayKey);
  const [openId, setOpenId] = useState<string | null>(null);
  const counts = answerCounts(family, RSVP_LABELS);
  const { shared } = details;
  return (
    <>
      <DialogHeader className="gap-0.5 pr-8 text-left">
        <DialogTitle className="font-display text-xl leading-7">{householdName(family)}</DialogTitle>
        <p className="text-sm text-tertiary">{counts}</p>
        {repliedAt && <p className="text-sm font-medium text-primary">Replied {longDay(repliedAt)}</p>}
      </DialogHeader>
      {(shared.facts.length > 0 || shared.message) && (
        <section aria-label="For the whole family" className="flex flex-col gap-2.5 rounded-xl bg-brand-primary px-3.5 py-3">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-brand-secondary">
            <Users className="size-3.5" aria-hidden />
            For the whole family
          </h3>
          <Facts facts={shared.facts} />
          {shared.message && <MessageLine message={shared.message} by={shared.messageBy} />}
        </section>
      )}
      <section aria-label="People" className="overflow-hidden rounded-xl border border-secondary">
        <ul>
          {family.map((person) => (
            <FamilyPersonRow
              key={person.id}
              person={person}
              props={props}
              facts={details.own.get(person.id)?.facts ?? []}
              message={details.own.get(person.id)?.message ?? null}
              showReply={!repliedAt}
              clicked={person.id === guest.id}
              open={openId === person.id}
              onToggle={() => setOpenId(openId === person.id ? null : person.id)}
            />
          ))}
        </ul>
        <ReadOnly on={onlyLook} className="p-1">
          <Button variant="ghost" size="sm" onClick={onEditFamily}>
            <span className="inline-flex items-center gap-1.5">
              <Pencil className="size-4" aria-hidden />
              Edit family
            </span>
          </Button>
        </ReadOnly>
      </section>
    </>
  );
}

function FamilyPersonRow({
  person,
  props,
  facts,
  message,
  showReply,
  clicked,
  open,
  onToggle,
}: {
  person: EventGuest;
  props: GuestDetailsDialogProps & { onEdit: (id: string) => void };
  facts: DetailFact[];
  message: GuestMessage | null;
  showReply: boolean;
  clicked: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { everyone, giftsInfo, linkFor, onlyLook = false, onEdit } = props;
  const { copied, copy } = useCopy(linkFor(person));
  const coming = person.rsvp_status !== "no" && person.rsvp_status !== "pending";
  const reply = person.rsvp_status === "pending" || showReply ? replyLine(person, everyone, { day: shortDay }) : null;
  const gifts = person.gifts ?? [];
  const panelId = `person-${person.id}`;
  const first = firstName(person.name);
  return (
    <li className={cx("border-b border-secondary", (clicked || open) && "bg-secondary")}>
      <div className="relative">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left outline-none hover:bg-primary_hover focus-visible:ring-2 focus-visible:ring-brand-solid focus-visible:ring-inset"
        >
          <Avatar guest={person} current={clicked} />
          <span className="flex min-w-0 flex-1 flex-col gap-px pt-1">
            <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-primary">
              <span className={cx(person.unnamed && "font-medium text-tertiary italic")}>{person.name}</span>
              {person.is_kid && <ChildChip />}
            </span>
            {coming &&
              facts.map((fact) => (
                <span key={fact.label} className="text-[13px] text-primary">
                  <span className="text-tertiary">{fact.label}:</span> {fact.value}
                </span>
              ))}
            {message && <span className="text-[13px] whitespace-pre-line text-primary">“{message.text}”</span>}
            {reply && <span className={cx("text-[13px]", reply.error ? "font-medium text-error-primary" : "text-tertiary")}>{reply.text}</span>}
            {!open && gifts.length > 0 && (
              <span className="flex items-center gap-1 text-[13px] text-brand-secondary">
                <Gift className="size-3.5 shrink-0" aria-hidden />
                {gifts.map(guestGiftTitle).join(", ")}
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5 pt-0.5">
            <RsvpPill status={person.rsvp_status} />
            {/* Room for the copy button, which sits over the row. */}
            <span aria-hidden="true" className="w-9 max-sm:w-11" />
            <ChevronDown aria-hidden className={cx("size-4 text-fg-quaternary transition-transform", open && "rotate-180")} />
          </span>
        </button>
        {/* Beside the row, not in it: a button can't hold another. */}
        <ReadOnly on={onlyLook} className="absolute top-1 right-8 max-sm:top-0">
          <Button variant="ghost" size="icon" className="size-9 max-sm:size-11" aria-label={`${copied ? "Copied" : "Copy"} ${first}’s link`} onClick={copy}>
            {copied ? <Check className="size-4 text-fg-success-primary" /> : <Link2 className="size-4" />}
          </Button>
        </ReadOnly>
      </div>
      {open && (
        <div id={panelId} className="flex flex-col gap-4 px-3 pt-1 pb-4 sm:pl-12">
          <Contact guest={person} everyone={everyone} onlyLook={onlyLook} />
          <ReadOnly on={onlyLook}>
            <GuestActions guest={person} props={props} withCopy={false} withMenu editLabel={`Edit ${first}`} onEdit={() => onEdit(person.id)} />
          </ReadOnly>
          <BounceAlert guest={person} onFix={() => onEdit(person.id)} onlyLook={onlyLook} />
          <Timeline guest={person} gifts={gifts} everyone={everyone} sentEmails={props.sentEmails} />
          <Gifts guest={person} info={giftsInfo} />
          <GuestHistory entries={person.other_events ?? []} />
        </div>
      )}
    </li>
  );
}

// ── Editing ──────────────────────────────────────────────────

function EditHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <DialogHeader className="-ml-2 flex-row items-center gap-1 pr-8 text-left">
      <Button variant="ghost" size="icon" aria-label="Back to details" onClick={onBack} className="size-9">
        <ChevronLeft className="size-5" />
      </Button>
      <DialogTitle className="font-display text-lg">{title}</DialogTitle>
    </DialogHeader>
  );
}

/**
 * An RSVP that stays as it is until the host opens its row, so it can't be
 * changed by accident. Closing the row again keeps the answer as it was.
 */
function RsvpChange({
  label,
  summary,
  note,
  open,
  onOpen,
  onKeep,
  value,
  onChange,
  options,
  hint,
}: {
  label: string;
  /** The answer as it is now. */
  summary: ReactNode;
  /** Under the row, such as the guest's note. */
  note?: ReactNode;
  open: boolean;
  onOpen: () => void;
  onKeep: () => void;
  value: RsvpStatus | null;
  onChange: (value: RsvpStatus) => void;
  options: RsvpStatus[];
  hint: string;
}) {
  return (
    <section aria-label="RSVP" className="flex flex-col rounded-xl border border-secondary">
      <button
        type="button"
        aria-expanded={open}
        onClick={open ? onKeep : onOpen}
        className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-4 py-2.5 text-left outline-focus-ring hover:bg-primary_hover focus-visible:outline-2"
      >
        <span className="text-sm font-medium text-secondary">{label}</span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 text-sm text-tertiary">{summary}</span>
        <ChevronDown aria-hidden className={cx("size-4 shrink-0 text-fg-quaternary transition-transform", open && "rotate-180")} />
      </button>
      {note && <div className="px-4 pt-1 pb-3 text-sm text-secondary">{note}</div>}
      {open && (
        <div className="flex flex-col gap-2 px-4 pt-1 pb-4">
          <SegmentedControl
            label="RSVP"
            hideLabel
            value={value}
            onChange={onChange}
            options={options.map((status) => ({ value: status, label: RSVP_LABELS[status] }))}
          />
          <p className="text-[13px] text-tertiary">{hint}</p>
        </div>
      )}
    </section>
  );
}

function FormFooter({
  busy,
  saving,
  canSave,
  onCancel,
  onSave,
  menu,
}: {
  busy: boolean;
  saving: boolean;
  canSave: boolean;
  onCancel: () => void;
  onSave: () => void;
  menu?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {menu ?? <span />}
      <div className="flex gap-2">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={onSave} disabled={busy || !canSave}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </div>
  );
}

function GuestEditForm(props: GuestDetailsDialogProps & { family: EventGuest[]; onBack: () => void }) {
  const { guest, family, askKids, eventId, maxPartySize, actions, tags, signups, onClose, onSaved, onBack } = props;
  const [name, setName] = useState(guest.name);
  const [email, setEmail] = useState(guest.email ?? "");
  const [phone, setPhone] = useState(guest.phone ? formatPhone(guest.phone) : "");
  const [child, setChild] = useState(Boolean(guest.is_kid));
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const [status, setStatus] = useState<RsvpStatus>(guest.rsvp_status);
  const [inviteMethod, setInviteMethod] = useState<string>(readInviteMethod(guest.invite_method) ?? "email");
  // A guest on their own sets their own limit, and can become a family here.
  // A family's limit and people are in Edit family.
  const onTheirOwn = family.length < 2;
  const [partyLimit, setPartyLimit] = useState(guest.max_party_size ? String(guest.max_party_size) : "event");
  const ownLimit = partyLimit === "event" ? null : Number(partyLimit);
  const [familyName, setFamilyName] = useState("");
  const [drafts, setDrafts] = useState<MemberDraft[]>([]);
  const typedMembers = membersToSend(drafts);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);

  // An email from the guest's account is theirs to change, not the host's.
  const detailsChanged =
    name.trim() !== guest.name ||
    (!guest.from_account && (email.trim().toLowerCase() || null) !== guest.email) ||
    editedPhone(phone, guest.phone) !== (guest.phone ?? null) ||
    (onTheirOwn && ownLimit !== (guest.max_party_size ?? null)) ||
    child !== Boolean(guest.is_kid);
  const rsvpChanged = rsvpOpen && status !== guest.rsvp_status;
  const methodChanged = (readInviteMethod(inviteMethod) ?? null) !== (readInviteMethod(guest.invite_method) ?? null);
  const familyChanged = onTheirOwn && typedMembers.length > 0;
  const first = firstName(guest.name);
  const replied = guest.rsvp_status !== "pending" && guest.responded_at;
  const setBy = setByHost(guest);
  const freesSignups = status === "no" && guest.rsvp_status !== "no" && (signups?.[guest.id]?.length ?? 0) > 0;

  const save = async () => {
    setBusy("save");
    setError("");
    const fail = (message: string) => {
      setError(message);
      setBusy(null);
    };
    if (detailsChanged) {
      const result = await answerFrom(actions.updateGuest(eventId, guest.id, {
        name,
        email: email.trim() || null,
        phone: editedPhone(phone, guest.phone),
        ...(onTheirOwn ? { maxPartySize: ownLimit } : { maxPartySize: guest.max_party_size ?? null }),
        kid: child,
      }));
      if (result.error) return fail(result.error);
    }
    if (rsvpChanged) {
      const result = await answerFrom(actions.setRsvp(eventId, guest.id, status));
      if (result.error) return fail(result.error);
    }
    if (methodChanged) {
      const result = await answerFrom(actions.setInviteMethod(eventId, guest.id, readInviteMethod(inviteMethod)));
      if (result.error) return fail(result.error);
    }
    if (familyChanged) {
      const result = await answerFrom(actions.addToFamily(eventId, guest.id, typedMembers), MAY_HAVE_SAVED);
      if (result.error) return fail(result.error);
      const named = cleanHouseholdName(familyName);
      if (named) {
        const renamed = await answerFrom(actions.updateFamily(eventId, guest.id, { name: named }));
        if (renamed.error) return fail(renamed.error);
      }
    }
    setBusy(null);
    onSaved();
    onBack();
  };

  const remove = async () => {
    setBusy("remove");
    const result = await answerFrom(actions.removeGuest(eventId, guest.id));
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    onSaved();
    onClose();
  };

  const showChild = askKids || Boolean(guest.is_kid);

  return (
    <>
      <EditHeader title={`Edit ${guest.name}`} onBack={onBack} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Name" value={name} onChange={setName} maxLength={100} />
        {guest.from_account ? (
          <Input
            label="Email"
            value={guest.email ?? "Private"}
            isDisabled
            hint={guest.email_hidden ? "Private to them. Invitations still reach it." : "Only they can change it."}
          />
        ) : (
          <Input label="Email" type="email" value={email} onChange={setEmail} />
        )}
        <Input label="Phone (optional)" type="tel" value={phone} onChange={setPhone} maxLength={40} hint="Only hosts see it." />
        {showChild && (
          // Lines up with the phone field beside it, under the space its label takes.
          <div className="flex items-start sm:pt-[34px]">
            <Checkbox isSelected={child} onChange={setChild} label="Child" />
          </div>
        )}
      </div>

      <RsvpChange
        label="RSVP"
        summary={
          <>
            <RsvpPill status={guest.rsvp_status} />
            {replied && (
              <span>
                {setBy ? setByText(setBy) : "Replied"} {shortDay(guest.responded_at!)}
              </span>
            )}
          </>
        }
        note={guest.rsvp_note ? <p>Their note: “{guest.rsvp_note}”</p> : null}
        open={rsvpOpen}
        onOpen={() => setRsvpOpen(true)}
        onKeep={() => {
          setRsvpOpen(false);
          setStatus(guest.rsvp_status);
        }}
        value={status}
        onChange={setStatus}
        // A waitlisted guest shows as waiting. The host can move them to going.
        options={hostRsvpChoices(guest.rsvp_status)}
        hint={`${replied && !setBy ? `Replaces ${first}’s own answer. ` : ""}They aren’t emailed.${freesSignups ? " What they signed up for is freed." : ""}`}
      />

      {onTheirOwn && (
        <GuestFamilyCard
          current={guest.id}
          people={[guest]}
          onReorder={() => {}}
          name={familyName}
          onNameChange={setFamilyName}
          defaultName={defaultHouseholdName([guest, ...typedMembers])}
          drafts={drafts}
          onDraftsChange={setDrafts}
          onTakeOut={async () => {}}
          busy={busy !== null}
          footer={
            <SelectField
              label="Max people per RSVP"
              value={partyLimit}
              onChange={setPartyLimit}
              options={guestPartyLimitOptions(maxPartySize, guest.max_party_size).map((option) => ({
                value: option.limit === null ? "event" : String(option.limit),
                label: option.label,
              }))}
            />
          }
        />
      )}

      <GuestTagsField
        tags={tags}
        guestName={guest.name}
        tagIds={guest.tag_ids ?? []}
        onAdd={async (tagName) => {
          const result = await answerFrom(actions.tagGuests(eventId, [guest.id], tagName));
          if (!result.error) onSaved();
          return result;
        }}
        onRemove={async (tagId) => {
          const result = await answerFrom(actions.untagGuests(eventId, [guest.id], tagId));
          if (!result.error) onSaved();
          return result;
        }}
      />

      <SelectField
        label="Invited"
        value={inviteMethod}
        onChange={setInviteMethod}
        options={[{ value: "email", label: "By email or text" }, ...INVITE_METHODS.map((m) => ({ value: m.id, label: m.label }))]}
      />

      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}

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
        <FormFooter
          busy={busy !== null}
          saving={busy === "save"}
          canSave={detailsChanged || rsvpChanged || methodChanged || familyChanged}
          onCancel={onBack}
          onSave={save}
          menu={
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
          }
        />
      )}
    </>
  );
}

function FamilyEditForm(props: GuestDetailsDialogProps & { family: EventGuest[]; onBack: () => void }) {
  const { guest, family, eventId, actions, onSaved, onBack } = props;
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
  const [partyLimit, setPartyLimit] = useState(guest.max_party_size ? String(guest.max_party_size) : "event");
  const ownLimit = partyLimit === "event" ? null : Number(partyLimit);
  const limitChanged = ownLimit !== (guest.max_party_size ?? null);
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const [everyone, setEveryone] = useState<RsvpStatus | null>(null);
  const [busy, setBusy] = useState<"save" | "family" | null>(null);
  const [error, setError] = useState("");
  // A request to join is approved or declined, never set by hand.
  const answerable = family.filter((g) => !isRequest(g.rsvp_status));
  const rsvpChanged = rsvpOpen && everyone !== null && answerable.some((g) => g.rsvp_status !== everyone);
  const changed = typedMembers.length > 0 || orderChanged || nameChanged || limitChanged || rsvpChanged;
  const counts = answerCounts(family, RSVP_LABELS);

  const save = async () => {
    setBusy("save");
    setError("");
    const fail = (message: string) => {
      setError(message);
      setBusy(null);
    };
    if (typedMembers.length > 0) {
      const result = await answerFrom(actions.addToFamily(eventId, guest.id, typedMembers), MAY_HAVE_SAVED);
      if (result.error) return fail(result.error);
    }
    if (nameChanged || orderChanged) {
      const result = await answerFrom(actions.updateFamily(eventId, guest.id, {
        ...(nameChanged ? { name: cleanHouseholdName(familyName) } : {}),
        ...(orderChanged ? { order } : {}),
      }));
      if (result.error) return fail(result.error);
    }
    if (limitChanged) {
      // The family's limit is saved on everyone in it (familyLimit).
      const result = await answerFrom(actions.updateGuest(eventId, guest.id, {
        name: guest.name,
        email: guest.email,
        phone: guest.phone ?? null,
        maxPartySize: ownLimit,
        kid: Boolean(guest.is_kid),
      }));
      if (result.error) return fail(result.error);
    }
    if (rsvpChanged && everyone) {
      // Only people whose answer changes, so the others keep the day they replied.
      for (const person of answerable.filter((g) => g.rsvp_status !== everyone)) {
        const result = await answerFrom(actions.setRsvp(eventId, person.id, everyone));
        if (result.error) return fail(result.error);
      }
    }
    setBusy(null);
    onSaved();
    onBack();
  };

  // Taking someone out is rare, and saves at once after the card asks.
  const takeOut = async (personId: string) => {
    setBusy("family");
    setError("");
    const result = await answerFrom(actions.leaveFamily(eventId, personId));
    setBusy(null);
    if (result.error) setError(result.error);
    else onSaved();
  };

  return (
    <>
      <EditHeader title="Edit family" onBack={onBack} />
      <GuestFamilyCard
        current={null}
        people={people}
        onReorder={(ids) => setDragged({ key: savedKey, ids })}
        name={familyName}
        onNameChange={setFamilyName}
        defaultName={defaultHouseholdName([...people, ...typedMembers])}
        drafts={drafts}
        onDraftsChange={setDrafts}
        onTakeOut={takeOut}
        busy={busy !== null}
        footer={
          <SelectField
            label="Can the family add more people?"
            value={partyLimit}
            onChange={setPartyLimit}
            options={familyLimitOptions(family.length, guest.max_party_size, MAX_PARTY_SIZE_LIMIT).map((option) => ({
              value: option.limit === null ? "event" : String(option.limit),
              label: option.label,
            }))}
          />
        }
      />
      <RsvpChange
        label="Everyone’s RSVP"
        summary={<span>{counts}</span>}
        open={rsvpOpen}
        onOpen={() => setRsvpOpen(true)}
        onKeep={() => {
          setRsvpOpen(false);
          setEveryone(null);
        }}
        value={everyone}
        onChange={setEveryone}
        options={["yes", "maybe", "no", "pending"]}
        hint={`Gives all ${answerable.length} the same answer, in place of their own. They aren’t emailed.`}
      />
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
      <FormFooter busy={busy !== null} saving={busy === "save"} canSave={changed} onCancel={onBack} onSave={save} />
    </>
  );
}
