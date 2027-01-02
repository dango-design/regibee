"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, Check, CircleHelp, Clock, ListChecks, Loader2, Pencil, Plus, X } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { Button } from "@/components/ui/button";
import { NO_CONFIRMATION_EMAIL } from "@/lib/account-levels";
import { answerFrom } from "@/lib/action-answer";
import { ACCENT_BUTTON } from "@/lib/invitation-style";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { AddressFields } from "@/components/address-fields";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { saveRsvpAnswers, submitRsvp, type RsvpAnswersInput, type RsvpInput } from "@/lib/actions/events";
import { formatEventDate, type ExchangeKind } from "@/lib/events";
import { addressFieldHint, type AddressAudience } from "@/lib/exchange-addresses";
import {
  MAX_CLAIM_NOTE_LENGTH,
  describeClaim,
  formatSlotDate,
  rowIsOpen,
  spotsLabel,
  type GuestSignupRow,
} from "@/lib/signups";
import {
  MAX_ANSWER_LENGTH,
  MAX_NAME_LENGTH,
  MAX_OPTION_LENGTH,
  answerRows,
  isChoice,
  isNamesQuestion,
  missingAnswers,
  movePersonAnswers,
  personAnswer,
  personName,
  plusOneCount,
  readAnswers,
  type RsvpAnswers,
  type RsvpQuestion,
} from "@/lib/rsvp-questions";
import { MAX_COMMENT_LENGTH } from "@/lib/event-guest-list";
import { cx } from "@/lib/utils/cx";
import { AccountPrompt } from "@/components/account-prompt";
import { AgreeToTerms } from "@/components/agree-to-terms";
import type { AccountPromptContext } from "@/lib/account-prompt";
import { AudienceButton } from "@/components/audience-button";
import {
  RSVP_MESSAGE_AUDIENCE_OPTIONS,
  RSVP_MESSAGE_AUDIENCE_TITLE,
  rsvpMessageAudienceLabel,
  type RsvpMessageAudience,
} from "@/lib/audience-icons";
import { RsvpWishlistStep, type RsvpWishlist } from "@/components/rsvp-wishlist-step";
import { RsvpGuestIdentity } from "@/components/rsvp-guest-identity";
import type { EmailChangeInput } from "@/lib/actions/events";
import { MAX_PERSON_NAME_LENGTH, firstName, greetingName, namesList, sendRsvpLabel } from "@/lib/households";
import type { RsvpGuest, RsvpPerson } from "@/lib/invitation-page-types";
import { SECTION_CARD } from "@/lib/invitation-style";
import { useReplyEffect } from "@/components/invitation-motion";

type Answer = "yes" | "maybe" | "no";

const PERSON_CARD = "flex flex-col gap-3 rounded-xl border bg-primary p-3.5";

// The light that circles the RSVP card until the guest replies: a short
// stretch of the invitation's accent (or Regibee's teal) moving along the
// border. It stands still for people who ask for less motion. Kept here, not
// in globals.css, so changing it doesn't re-capture every story.
const SPARK_CSS = `
@property --rsvp-spark { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
@keyframes rsvp-spark { to { --rsvp-spark: 360deg; } }
.rsvp-spark { position: relative; --spark: var(--invitation-accent, var(--color-bg-brand-solid)); }
.rsvp-spark::before {
  content: "";
  position: absolute;
  inset: -1px;
  padding: 1.5px;
  border-radius: inherit;
  background: conic-gradient(
    from var(--rsvp-spark),
    transparent 0deg 240deg,
    color-mix(in srgb, var(--spark) 35%, transparent) 290deg,
    var(--spark) 318deg,
    color-mix(in srgb, var(--spark) 35%, transparent) 345deg,
    transparent 360deg
  );
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  animation: rsvp-spark 7s linear infinite;
  pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
  .rsvp-spark::before { animation: none; display: none; }
}
`;

// The send button, once the guest has picked an answer: it pops in, then a
// soft light sweeps across it every few seconds, since sending is the one
// thing left to do. Still for people who ask for less motion. Kept here for
// the same reason as SPARK_CSS.
const SEND_CSS = `
@keyframes rsvp-send-pop { from { transform: scale(0.96); } to { transform: scale(1); } }
@keyframes rsvp-send-sheen { from { transform: translateX(-120%); } 45%, to { transform: translateX(120%); } }
.rsvp-send { overflow: hidden; isolation: isolate; animation: rsvp-send-pop 400ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.rsvp-send::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(110deg, transparent 30%, rgb(255 255 255 / 0.4) 50%, transparent 70%);
  transform: translateX(-120%);
  animation: rsvp-send-sheen 3.6s ease-in-out 0.8s infinite;
  pointer-events: none;
}
.rsvp-send:not(:disabled):hover { transform: translateY(-1px); box-shadow: 0 6px 16px -6px rgb(0 0 0 / 0.35); }
@media (prefers-reduced-motion: reduce) {
  .rsvp-send { animation: none; }
  .rsvp-send::after { display: none; }
  .rsvp-send:not(:disabled):hover { transform: none; }
}
`;

/** A reply-by date for the pill beside the heading: "Dec 20". Noon, so no time zone moves the day. */
function shortDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const PARTY_ANSWERS: { value: Answer; label: string; icon: typeof Check }[] = [
  { value: "yes", label: "Going", icon: Check },
  { value: "maybe", label: "Maybe", icon: CircleHelp },
  { value: "no", label: "Can't go", icon: X },
];

// A gift exchange with no get-together asks only whether you're in.
const EXCHANGE_ANSWERS: { value: Answer; label: string; icon: typeof Check }[] = [
  { value: "yes", label: "I'm in", icon: Check },
  { value: "no", label: "Not this year", icon: X },
];

// A meal train has no get-together either: guests say whether they can help.
const MEAL_TRAIN_ANSWERS: { value: Answer; label: string; icon: typeof Check }[] = [
  { value: "yes", label: "I can help", icon: Check },
  { value: "no", label: "Not this time", icon: X },
];

type Shown = Answer | "waitlist" | "requested" | "declined";

const SUMMARY: Record<Shown, string> = {
  yes: "You're going",
  maybe: "You're maybe attending",
  no: "You can't make it",
  waitlist: "You're on the waitlist",
  requested: "Your request is with the host",
  declined: "The host couldn't add you this time",
};

export type { RsvpGuest };

/** A family member's answer, on the answered RSVP. */
const FAMILY_SUMMARY: Record<Shown, string> = {
  yes: "Going",
  maybe: "Maybe",
  no: "Can't go",
  waitlist: "On the waitlist",
  requested: "Asked to come",
  declined: "Not added",
};

export interface RsvpFormProps {
  slug: string;
  /** The guest from a personal link, or null for someone on the plain event link. */
  guest: RsvpGuest | null;
  token: string | null;
  /** Whether people without a personal link can RSVP. */
  openRsvp: boolean;
  /** With openRsvp, someone on the plain link asks to join, and a host approves them. */
  askToJoin?: boolean;
  /** The guest can post a public message to the comments with their RSVP. */
  publicMessage?: boolean;
  maxPartySize: number;
  /** Ask how many of the party are kids. */
  askKids?: boolean;
  /** The event's gift exchange, when it has one. A missing kind is a draw. */
  exchange?: { kind?: ExchangeKind; mailed: boolean; drawn: boolean; addresses?: AddressAudience } | null;
  /**
   * Everyone gives everyone: the guest's wishlist and lists to pick from, for
   * the step after they say they're coming (rsvp-wishlist-step.tsx).
   */
  wishlist?: RsvpWishlist | null;
  /** The event's day is over. */
  passed: boolean;
  /** The event's sign-up sheet, as this guest sees it. Guests pick rows here. */
  signup?: { title: string; rows: GuestSignupRow[] } | null;
  /** A meal train: guests say whether they can help and pick days, with no party size. */
  mealTrain?: boolean;
  /** What the host asks besides how many are coming (src/lib/rsvp-questions.ts). */
  questions?: RsvpQuestion[];
  /**
   * RSVPs are closed for another reason than the day passing: the host
   * cancelled the event, or closed RSVPs on the reply-by date.
   */
  closed?: "cancelled" | "deadline" | null;
  /** The reply-by date (YYYY-MM-DD), for the line saying RSVPs closed. */
  rsvpBy?: string | null;
  /** Spots left under the event's limit, or null with no limit. A "yes" past it joins the waitlist. */
  spotsLeft?: number | null;
  submitAction?: (
    input: RsvpInput,
  ) => Promise<{ error: string | null; token?: string; waitlisted?: boolean; requested?: boolean; confirmationSkipped?: true }>;
  saveAnswersAction?: (input: RsvpAnswersInput) => Promise<{ error: string | null }>;
  /** For stories: sends a guest's new email to the host. */
  requestEmailChangeAction?: (input: EmailChangeInput) => Promise<{ error: string | null }>;
  /** The viewer has no account, so the form asks them to agree to the terms. */
  signedOut?: boolean;
  /**
   * The viewer is signed out: once they've answered, a card under the RSVP
   * offers a free account (src/components/account-prompt.tsx). Which wording
   * it uses follows the kind of event (rsvpPromptContext).
   */
  offerAccount?: AccountPromptContext | null;
  /**
   * The invitation designer's preview: the form answers Going by itself, as a
   * guest would, plays the host's reply effect and calls this once it's done.
   * Nothing is sent.
   */
  onDemoReply?: () => void;
}

// When each step of onDemoReply starts, in milliseconds: long enough apart to follow.
const DEMO_STEPS = { answer: 700, scroll: 1200, send: 1900, done: 2500 };

function rowName(row: Pick<GuestSignupRow, "label" | "slotDate">) {
  return row.slotDate ? `${formatSlotDate(row.slotDate)}: ${row.label}` : row.label;
}

/** One person on the form: the guest, someone in their family, or someone they're adding. */
interface PersonCard {
  key: string;
  /** Their guest id. Missing for someone being added. */
  id?: string;
  name: string;
  unnamed: boolean;
  kid: boolean;
  email: string;
  /** The family added them, so the guest can rename them, change their email or take them off. */
  editable: boolean;
  answer: Answer | null;
  /** Hasn't answered and nobody picked for them yet: they follow the guest's own answer. */
  follows: boolean;
  /** What they were before, shown on their card: "waitlist" for someone waiting. */
  saved: Shown | null;
  /** Their own answers to the questions asked for each person. */
  answers: RsvpAnswers;
  /** A name draw: whether they're in the gift exchange, with their wishlist and address. */
  join: boolean;
  wishlistUrl: string;
  giftIdeas: string;
  address: string;
}

const COMING = new Set(["yes", "maybe", "waitlist"]);

function cardFor(person: RsvpPerson, exchangeOpen: boolean): PersonCard {
  const saved = person.status === "pending" || person.status === "requested" || person.status === "declined" ? null : (person.status as Shown);
  return {
    key: person.id,
    id: person.id,
    name: person.unnamed ? "" : person.name,
    unnamed: Boolean(person.unnamed),
    kid: Boolean(person.kid),
    email: person.email ?? "",
    editable: Boolean(person.addedByFamily),
    answer: saved === "waitlist" ? "yes" : saved === "yes" || saved === "maybe" || saved === "no" ? saved : null,
    follows: !saved,
    saved,
    answers: person.answers ?? {},
    join: exchangeOpen && !saved ? true : Boolean(person.inExchange),
    wishlistUrl: person.wishlistUrl ?? "",
    giftIdeas: person.giftIdeas ?? "",
    address: person.shippingAddress ?? "",
  };
}

/** The RSVP box on the event page. */
export function RsvpForm({
  slug,
  guest,
  token,
  openRsvp,
  askToJoin = false,
  publicMessage = false,
  maxPartySize,
  askKids = false,
  exchange = null,
  wishlist = null,
  passed,
  signup = null,
  mealTrain = false,
  questions = [],
  closed = null,
  rsvpBy = null,
  spotsLeft = null,
  submitAction = submitRsvp,
  saveAnswersAction = saveRsvpAnswers,
  requestEmailChangeAction,
  signedOut = false,
  offerAccount = null,
  onDemoReply,
}: RsvpFormProps) {
  const playReplyEffect = useReplyEffect();
  const router = useRouter();
  // Everyone gives everyone: everyone who's coming takes part, with a wishlist.
  const everyone = exchange?.kind === "everyone";
  // Mailed gifts: there's no get-together, so the exchange is the whole event.
  const exchangeOnly = Boolean(exchange?.mailed);
  // No party to come to: nobody to add, and answers that fit.
  const noParty = exchangeOnly || mealTrain;
  const rows = signup?.rows ?? [];
  // The rows this guest has, with what they're bringing.
  const minePicks = () => new Map(rows.filter((r) => r.mine).map((r) => [r.id, r.mine?.note ?? ""]));
  const [picks, setPicks] = useState<Map<string, string>>(minePicks);
  // A name draw people can still join or leave.
  const exchangeOpen = Boolean(exchange) && !everyone && !exchangeOnly && !exchange?.drawn;
  // Everyone else in the guest's family, who they can answer for (src/lib/family-rsvp.ts).
  const savedFamily = guest?.family ?? [];
  // The answer just sent, shown until the refreshed page brings it back.
  const [saved, setSaved] = useState<{
    status: Shown;
    note: string | null;
    inExchange: boolean;
    picks: Map<string, string>;
    answers: RsvpAnswers;
    family: { name: string; status: Shown }[];
    /** Only the answers to the questions changed, so there's no thanks line. */
    answersOnly?: boolean;
    /** Their confirmation email was over a limit, so none is coming. */
    emailSkipped?: boolean;
  } | null>(null);
  const current =
    saved ??
    (guest && guest.status !== "pending"
      ? {
          status: guest.status as Shown,
          note: guest.note,
          inExchange: Boolean(guest.inExchange),
          picks: minePicks(),
          answers: guest.answers ?? {},
          family: savedFamily.filter((p) => p.status !== "pending").map((p) => ({ name: p.name, status: p.status as Shown })),
        }
      : null);
  const responded = current?.status ?? null;
  const [editing, setEditing] = useState(!responded);
  const [editingAnswers, setEditingAnswers] = useState(false);
  // Someone on the waitlist said yes, so the form starts on Going.
  const [answer, setAnswer] = useState<Answer | null>(
    responded === "waitlist" ? "yes" : responded === "requested" || responded === "declined" ? null : responded,
  );
  // "Ask to join": someone on the plain link sends a request, which a host
  // approves. They can't send a no: there's nothing to say no to yet.
  const asking = askToJoin && !guest;
  // RSVPs closed for good: the day passed, the host closed them, or the event is cancelled.
  const locked = passed || Boolean(closed);
  // Everyone else on the form: the family, then anyone the guest adds.
  const [people, setPeople] = useState<PersonCard[]>(() => savedFamily.map((p) => cardFor(p, exchangeOpen)));
  const nextKey = useRef(0);
  // One message box. It goes to the comments, or with "Only the hosts" picked
  // beside its label, to the hosts as a private note. A note already sent starts it private.
  const [message, setMessage] = useState(guest?.note ?? "");
  const [privateMessage, setPrivateMessage] = useState(Boolean(guest?.note) || !publicMessage || askToJoin);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // New guests join the exchange unless they say otherwise.
  const [join, setJoin] = useState(guest?.status === "pending" || !guest ? true : Boolean(guest.inExchange));
  const [wishlistUrl, setWishlistUrl] = useState(guest?.wishlistUrl ?? "");
  const [giftIdeas, setGiftIdeas] = useState(guest?.giftIdeas ?? "");
  const [address, setAddress] = useState(guest?.shippingAddress ?? "");
  // The guest's own answers to the host's questions: theirs, and the ones asked once.
  const [replies, setReplies] = useState<RsvpAnswers>(guest?.answers ?? {});
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  // The token a new guest gets back from their RSVP, before the page reloads with it.
  const [newToken, setNewToken] = useState<string | null>(null);
  const answersRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef<HTMLDivElement>(null);
  const answeredRef = useRef<HTMLElement>(null);
  const endDemo = useEffectEvent(() => {
    playReplyEffect("yes", sendRef.current);
    setSaved({ status: "yes", note: null, inExchange: Boolean(exchange), picks: new Map(), answers: {}, family: [] });
    setSending(false);
    setEditing(false);
    onDemoReply?.();
  });
  // The demo's end takes onDemoReply away, so this keeps what the form started with.
  const [demoing] = useState(Boolean(onDemoReply));
  useEffect(() => {
    if (!demoing) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const show = (element: Element | null) => element?.scrollIntoView({ block: "center", behavior });
    show(answersRef.current);
    const steps = [
      setTimeout(() => setAnswer("yes"), DEMO_STEPS.answer),
      setTimeout(() => show(sendRef.current), DEMO_STEPS.scroll),
      setTimeout(() => setSending(true), DEMO_STEPS.send),
      setTimeout(endDemo, DEMO_STEPS.done),
    ];
    return () => steps.forEach(clearTimeout);
  }, [demoing]);
  // The answer takes the form's place, which is taller. It goes where the send
  // button was, before anything is drawn, so the effect plays around it.
  useLayoutEffect(() => {
    if (demoing && saved) answeredRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [demoing, saved]);
  const allAnswers = exchangeOnly ? EXCHANGE_ANSWERS : mealTrain ? MEAL_TRAIN_ANSWERS : PARTY_ANSWERS;
  const answers = asking ? allAnswers.filter((a) => a.value !== "no") : allAnswers;
  const question = exchangeOnly ? "are you in?" : mealTrain ? "can you help?" : "can you make it?";
  const heading = asking
    ? "Ask to join"
    : guest
      ? `Hi ${greetingName([{ name: guest.name }, ...savedFamily])}, ${question}`
      : question[0].toUpperCase() + question.slice(1);

  // A cancelled event's invitation says so at the top. There's nothing to answer.
  if (closed === "cancelled") return null;

  if (!guest && !openRsvp) {
    return (
      <section aria-labelledby="rsvp-heading" className={cx("rounded-2xl border border-secondary p-5", SECTION_CARD)}>
        <h2 id="rsvp-heading" className="font-display text-xl font-semibold">RSVP</h2>
        <p className="mt-1 text-tertiary">To RSVP, open the link in your invitation email.</p>
      </section>
    );
  }

  // Someone who asked to join sees their request, and nothing only guests see.
  if (current && (current.status === "requested" || current.status === "declined")) {
    const others = savedFamily.filter((p) => p.status === current.status).map((p) => p.name);
    return (
      <section aria-labelledby="rsvp-heading" className={cx("rounded-2xl border border-secondary p-5", SECTION_CARD)}>
        <h2 id="rsvp-heading" className="font-display text-xl font-semibold">
          {SUMMARY[current.status]}
        </h2>
        <p className="mt-1 text-tertiary">
          {current.status === "requested"
            ? `You asked to come${others.length > 0 ? ` with ${namesList(others)}` : ""}. We'll email you when the host answers.`
            : "Get in touch with the host if you think this was a mistake."}
        </p>
      </section>
    );
  }

  if (current && !editing) {
    const signedUp = rows
      .filter((row) => current.picks.has(row.id))
      .map((row) => describeClaim({ label: row.label, slotDate: row.slotDate, note: current.picks.get(row.id) || null }));
    const changeLabel =
      exchange && current.inExchange && !everyone
        ? "Change your answer or wishlist"
        : signup && current.status !== "no"
          ? "Change RSVP or sign-ups"
          : "Change RSVP";
    const answeredHeading = exchangeOnly
      ? current.status === "yes"
        ? "You're in the gift exchange"
        : "You're sitting this one out"
      : mealTrain
        ? current.status === "yes"
          ? "You're signed up to help"
          : "You're sitting this one out"
        : SUMMARY[current.status];
    // The thanks shows only right after saving. On a later visit the heading says it all.
    const subline =
      current.status === "waitlist"
        ? "The event is full. If a spot opens up, you're in."
        : saved && !saved.answersOnly
          ? current.status === "no" && current.family.every((p) => p.status === "no")
            ? "Thanks for letting the host know."
            : "Thanks! The host has your answer."
          : null;
    const answerPeople: AnswerPerson[] = [
      ...(current.status !== "no" ? [{ id: guest?.id ?? "", name: "you", answers: current.answers, me: true }] : []),
      ...savedFamily
        .filter((p) => COMING.has(p.status))
        .map((p) => ({ id: p.id, name: p.unnamed ? p.name : firstName(p.name), answers: p.answers ?? {}, me: false })),
    ];
    // A guest changes their answers on their own link. Once RSVPs close, they only see them.
    const answersToken = locked ? null : (token ?? newToken);
    const canEditAnswers =
      Boolean(answersToken) && answerPeople.length > 0 && questions.some((q) => !isNamesQuestion(q));
    const answered = (
      <section ref={answeredRef} aria-labelledby="rsvp-heading" className={cx("group/answered rounded-2xl border border-secondary p-5", SECTION_CARD)}>
        <div className="flex items-start gap-3">
          <StatusMark status={current.status} />
          <div className="min-w-0 flex-1 self-center">
            <h2 id="rsvp-heading" className="font-display text-xl font-semibold">
              {answeredHeading}
            </h2>
            {subline && <p className="text-sm text-tertiary">{subline}</p>}
            {saved?.emailSkipped && (
              <p className="text-sm text-tertiary">{NO_CONFIRMATION_EMAIL} Come back to this page to change your RSVP.</p>
            )}
          </div>
          {/* One edit control. Changing the RSVP emails the host again; editing
              the answers alone doesn't, so with answers to edit it offers both. */}
          {!locked && (
            <EditAnswered
              changeLabel={changeLabel}
              onChange={() => setEditing(true)}
              onEditAnswers={canEditAnswers ? () => setEditingAnswers(true) : null}
            />
          )}
        </div>
        {/* Each person in the family, with their own answer. */}
        {current.family.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {current.family.map((person, i) => (
              <li key={i} className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary"
                >
                  {person.name.trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-primary">{person.name}</span>
                <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", STATUS_BADGE[person.status])}>
                  {FAMILY_SUMMARY[person.status]}
                </span>
              </li>
            ))}
          </ul>
        )}
        {closed === "deadline" && (
          <p className="mt-3 text-sm text-tertiary">
            RSVPs are closed. To change your answer, get in touch with the host.
          </p>
        )}
        {exchange && !everyone && !exchangeOnly && current.status !== "no" && (
          <p className="mt-3 text-sm text-secondary">
            {current.inExchange ? "You're in the gift exchange." : "You're not in the gift exchange."}
          </p>
        )}
        {exchange && !everyone && current.inExchange && !exchange.drawn && (
          <p className="mt-1 text-sm text-tertiary">We&apos;ll email you when names are drawn.</p>
        )}
        {/* The answers, sign-ups and note, under a line. Empty, it hides. */}
        <div className="mt-4 flex flex-col gap-3 border-t border-secondary pt-4 empty:hidden">
          {questions.length > 0 && (
            <YourAnswers
              questions={questions}
              people={answerPeople}
              token={answersToken}
              signedOut={signedOut}
              slug={slug}
              saveAction={saveAnswersAction}
              editing={editingAnswers}
              onEditingChange={setEditingAnswers}
              onSaved={(next) => {
                setReplies(next);
                setSaved({ ...current, answers: next, answersOnly: true });
                router.refresh();
              }}
            />
          )}
          {(signedUp.length > 0 || current.note) && !editingAnswers && (
            <dl className="flex flex-col gap-3">
              {signedUp.length > 0 && (
                <DetailRow label="You signed up for">
                  <ul className="flex flex-col gap-0.5">
                    {signedUp.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </DetailRow>
              )}
              {current.note && (
                <DetailRow label="Your private note">
                  <span className="whitespace-pre-line">{current.note}</span>
                </DetailRow>
              )}
            </dl>
          )}
        </div>
        {/* The wishlist comes after the RSVP, as its own quieter part. */}
        {everyone && current.status !== "no" && wishlist && (
          <RsvpWishlistStep slug={slug} token={token ?? newToken ?? ""} {...wishlist} />
        )}
      </section>
    );
    // An account finds the event by the guest's email, so a guest the host
    // added without one isn't offered it.
    const guestEmail = guest ? (guest.email ?? null) : email.trim() || null;
    if (!offerAccount || !guestEmail) return answered;
    // Their name fills in the sign-up form too, but not "Maria's guest".
    const guestName = guest ? (guest.unnamed ? null : guest.name) : name.trim() || null;
    // Logging in comes back to the guest's own link, where their answer shows.
    const ownLink = token ?? newToken;
    return (
      <>
        {answered}
        <AccountPrompt
          context={offerAccount}
          returnTo={ownLink ? `/e/${slug}?g=${encodeURIComponent(ownLink)}` : `/e/${slug}`}
          email={guestEmail}
          name={guestName}
          className={SECTION_CARD}
        />
      </>
    );
  }

  if (passed) {
    return (
      <section aria-labelledby="rsvp-heading" className={cx("rounded-2xl border border-secondary p-5", SECTION_CARD)}>
        <h2 id="rsvp-heading" className="font-display text-xl font-semibold">This event has passed</h2>
        <p className="mt-1 text-tertiary">RSVPs are closed.</p>
      </section>
    );
  }

  if (closed === "deadline") {
    return (
      <section aria-labelledby="rsvp-heading" className={cx("rounded-2xl border border-secondary p-5", SECTION_CARD)}>
        <h2 id="rsvp-heading" className="font-display text-xl font-semibold">RSVPs are closed</h2>
        <p className="mt-1 text-tertiary">
          {rsvpBy ? `The host asked for replies by ${formatEventDate(rsvpBy)}. ` : ""}Get in touch with the host.
        </p>
      </section>
    );
  }

  // A guest already going keeps their spots. Anyone else saying yes may join the waitlist.
  const holdsSpots = guest?.status === "yes";
  const spotsText =
    spotsLeft === null || holdsSpots || asking
      ? null
      : spotsLeft === 0
        ? "The event is full. Say you're going to join the waitlist."
        : spotsLeft <= 10
          ? `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left.`
          : null;

  const attending = answer === "yes" || answer === "maybe";
  // Each person's answer: their own, or the guest's while they follow it.
  const answerOf = (card: PersonCard): Answer | null => (card.follows ? answer : card.answer);
  const comingOf = (card: PersonCard) => {
    const a = answerOf(card);
    return a === "yes" || a === "maybe";
  };
  const perPerson = questions.filter((q) => q.per === "person" && !isNamesQuestion(q));
  const onceQuestions = questions.filter((q) => q.per === "party" && !isNamesQuestion(q));
  // How many more the family can add: the form's people count toward its limit.
  const room = noParty ? 0 : Math.max(maxPartySize - 1 - people.length, 0);
  const anyoneComing = attending || people.some(comingOf);
  // The cards show when there's a family, someone to add, or something to ask each person.
  const showPeople = people.length > 0 || (!noParty && attending && (room > 0 || perPerson.length > 0));
  const label = (card: PersonCard, i: number) => card.name.trim() || (card.unnamed ? `${firstName(guest?.name ?? (name || "Your"))}'s guest` : `Guest ${i + 2}`);
  const update = (key: string, patch: Partial<PersonCard>) => {
    setError("");
    setPeople((list) => list.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  };
  /** The questions asked of one person, inside their card. */
  const personQuestions = (own: RsvpAnswers, onChange: (next: RsvpAnswers) => void, who: string) =>
    perPerson.length > 0 && (
      <div className="flex flex-col gap-3">
        {perPerson.map((q) => (
          <fieldset key={q.id} className="flex flex-col">
            <QuestionLegend question={q} small />
            <AnswerField
              question={q}
              value={personAnswer(own, q.id, 0)}
              onChange={(value) => onChange({ ...own, [q.id]: [value] as string[] | string[][] })}
              label={`${q.label}, for ${who}`}
            />
          </fieldset>
        ))}
      </div>
    );
  // A request picks sign-ups and joins the exchange once it's approved, from the guest's own link.
  const showSignup = Boolean(signup) && attending && !asking;
  // After the draw nobody joins or leaves here, but people in it can still
  // update their wishlist and address.
  const alreadyIn = Boolean(guest?.inExchange);
  const canChooseJoin = exchangeOpen && attending;
  const inExchange = exchange
    ? everyone
      ? attending
      : exchange.drawn
        ? alreadyIn
        : exchangeOnly
          ? answer === "yes"
          : attending && join
    : false;
  const exchangeFor = (card: PersonCard) => {
    if (!exchange || asking) return undefined;
    const a = answerOf(card) ?? "no";
    const coming = a === "yes" || a === "maybe";
    if (everyone) return { join: coming };
    const isIn = exchange.drawn ? card.join : exchangeOnly ? a === "yes" : coming && card.join;
    return { join: isIn, wishlistUrl: card.wishlistUrl, giftIdeas: card.giftIdeas, shippingAddress: card.address };
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const sendButton = (event.nativeEvent as SubmitEvent).submitter;
    if (!answer) {
      setError(
        exchangeOnly
          ? "Choose I'm in or Not this year."
          : mealTrain
            ? "Choose I can help or Not this time."
            : asking
              ? "Choose Going or Maybe."
              : "Choose Going, Maybe or Can't go.",
      );
      return;
    }
    const unanswered = people.find((card) => !answerOf(card));
    if (unanswered) {
      setError(`Choose an answer for ${label(unanswered, people.indexOf(unanswered))}.`);
      return;
    }
    if (exchange?.mailed && inExchange && !address.trim()) {
      setError("Add a shipping address.");
      return;
    }
    if (mealTrain && answer === "yes" && picks.size === 0) {
      setError("Pick at least one day you can help.");
      return;
    }
    // The same check the server makes, so a missing answer shows at once.
    if (anyoneComing) {
      const once = readAnswers(onceQuestions, replies, 1);
      if ("error" in once) {
        setError(once.error);
        return;
      }
    }
    const check = (own: RsvpAnswers, who: string) => {
      const read = readAnswers(perPerson, own, 1);
      return "error" in read ? (people.length > 0 ? `${read.error.replace(/\.$/, "")} for ${who}.` : read.error) : null;
    };
    const problem =
      (attending ? check(replies, "you") : null) ??
      people.map((card, i) => (comingOf(card) ? check(card.answers, label(card, i)) : null)).find(Boolean) ??
      null;
    if (problem) {
      setError(problem);
      return;
    }
    setSending(true);
    setError("");
    const mine = { ...Object.fromEntries(perPerson.map((q) => [q.id, replies[q.id]]).filter(([, v]) => v !== undefined)) } as RsvpAnswers;
    const result = await answerFrom(
      submitAction({
        slug,
        token,
        name: guest ? undefined : name,
        email: guest ? undefined : email,
        status: answer,
        family: [
          { id: guest?.id ?? "", status: answer, answers: mine, exchange: undefined },
          ...people.map((card) => ({
            ...(card.id ? { id: card.id } : {}),
            ...(card.editable || !card.id ? { name: card.name.trim(), kid: card.kid, email: card.email.trim().toLowerCase() } : {}),
            status: answerOf(card)!,
            answers: card.answers,
            exchange: exchangeFor(card),
          })),
        ],
        note: privateMessage ? message : "",
        ...(publicMessage && !asking && !privateMessage && message.trim() ? { publicMessage: message } : {}),
        // When everyone gives everyone, the wishlist comes after, in its own step.
        exchange: exchange && !asking
          ? everyone
            ? { join: inExchange, ...(exchange.mailed && inExchange ? { shippingAddress: address } : {}) }
            : { join: inExchange, wishlistUrl, giftIdeas, shippingAddress: address }
          : undefined,
        signups: signup && !asking
          ? answer === "no"
            ? []
            : [...picks].map(([itemId, itemNote]) => ({ itemId, note: itemNote }))
          : undefined,
        // The questions asked once, for everyone coming.
        answers: Object.fromEntries(onceQuestions.map((q) => [q.id, replies[q.id]]).filter(([, v]) => v !== undefined)) as RsvpAnswers,
      }),
      // A first answer from the event's plain link shows in the guest's email,
      // not on this page after a reload.
      token
        ? "Your RSVP may have been sent. Reload the page to check before you try again."
        : "Your RSVP may have been sent. Check your email before you try again.",
    );
    if (result.error) {
      setError(result.error);
      setSending(false);
      return;
    }
    // Someone on the plain link now has their own: switch to it, so the page
    // shows their answer and the address bar holds a link they can come back to.
    if (!token && result.token) {
      setNewToken(result.token);
      router.replace(`/e/${slug}?g=${encodeURIComponent(result.token)}`, { scroll: false });
    }
    router.refresh();
    // Going or Maybe gets the host's reply effect. A request or a place on the
    // waitlist isn't a yes yet.
    if (answer !== "no" && !result.requested && !result.waitlisted) playReplyEffect(answer, sendButton);
    setSaved({
      status: result.requested ? "requested" : result.waitlisted ? "waitlist" : answer,
      family: people.map((card, i) => ({ name: label(card, i), status: answerOf(card)! })),
      note: privateMessage ? message.trim() || null : null,
      inExchange,
      picks: answer === "no" ? new Map() : new Map(picks),
      answers: replies,
      emailSkipped: Boolean(result.confirmationSkipped),
    });
    if (answer === "no") setPicks(new Map());
    // A public message is in the comments now. Another RSVP starts a new one.
    if (!privateMessage) setMessage("");
    setSending(false);
    setEditing(false);
  };

  const togglePick = (id: string, on: boolean) => {
    setError("");
    setPicks((current) => {
      const next = new Map(current);
      if (on) next.set(id, current.get(id) ?? "");
      else next.delete(id);
      return next;
    });
  };

  // Until they reply, a light circles the card's edge, since this is what a
  // guest needs to do first. Changing an answer later has no light.
  const spark = !responded;
  // The send button stands out once there's an answer to send.
  const ready = answer !== null && !sending;
  const replyBy = rsvpBy ? shortDate(rsvpBy) : null;

  return (
    <section
      aria-labelledby="rsvp-heading"
      className={cx("rounded-2xl border border-secondary p-5", SECTION_CARD, spark && "rsvp-spark")}
    >
      {spark && (
        <style href="rsvp-spark" precedence="default">
          {SPARK_CSS}
        </style>
      )}
      <div className="flex items-start justify-between gap-3">
        <h2 id="rsvp-heading" className="font-display text-xl font-semibold">{heading}</h2>
        {replyBy && !responded && (
          <span className="mt-0.5 shrink-0 rounded-full bg-brand-primary px-2.5 py-1 text-xs font-medium whitespace-nowrap text-brand-secondary">
            Reply by {replyBy}
          </span>
        )}
      </div>
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
        <div
          ref={answersRef}
          role="group"
          aria-label="Your answer"
          className={cx("grid gap-2", answers.length === 3 ? "grid-cols-3" : "grid-cols-2")}
        >
          {answers.map(({ value, label: text, icon: Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={answer === value}
              onClick={() => {
                setAnswer(value);
                setError("");
              }}
              className={cx(
                "flex min-h-12 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-2 py-3 text-sm font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid sm:flex-row sm:gap-1.5",
                answer === value
                  ? "border-brand-solid bg-brand-solid text-primary_on-brand"
                  : "border-secondary text-primary hover:border-primary",
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
              {text}
            </button>
          ))}
        </div>
        {spotsText && <p className="-mt-2 text-sm text-tertiary">{spotsText}</p>}

        {/* On their own link, the guest's name and email show locked. */}
        {guest && (
          <RsvpGuestIdentity slug={slug} token={token} guest={guest} requestAction={requestEmailChangeAction} />
        )}
        {!guest && (
          <div className="flex flex-col gap-4">
            <Input label="Your name" name="name" value={name} onChange={setName} isRequired autoComplete="name" />
            <Input
              label="Email"
              name="email"
              type="email"
              value={email}
              onChange={setEmail}
              isRequired
              autoComplete="email"
              hint={asking ? "We'll email you when the host answers." : "We'll email you a link to change your answer."}
            />
          </div>
        )}

        {showPeople && (
          <fieldset className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <legend className="font-medium text-primary">Your party</legend>
              {room > 0 && <span className="text-sm text-tertiary">Up to {maxPartySize} people</span>}
            </div>

            {attending && perPerson.length > 0 && (
              <div className={cx(PERSON_CARD, "border-brand-solid")}>
                <p className="font-medium text-primary">
                  {guest?.name ?? (name.trim() || "You")}
                  <span className="font-normal text-tertiary"> · you</span>
                </p>
                {personQuestions(replies, setReplies, "you")}
              </div>
            )}

            {people.map((card, i) => {
              const a = answerOf(card);
              const coming = comingOf(card);
              const who = label(card, i);
              return (
                <div key={card.key} className={cx(PERSON_CARD, coming ? "border-brand-solid" : "border-secondary")}>
                  {card.editable || !card.id ? (
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label={`Name of ${who}`}
                        placeholder="Name"
                        value={card.name}
                        onChange={(value) => update(card.key, { name: value })}
                        maxLength={MAX_PERSON_NAME_LENGTH}
                        className="min-w-0 flex-1"
                      />
                      {askKids && (
                        <Checkbox
                          isSelected={card.kid}
                          onChange={(kid) => update(card.key, { kid })}
                          label={<span className="font-normal">Child</span>}
                          className="min-h-11 shrink-0 items-center px-1"
                        />
                      )}
                      {!noParty && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${who}`}
                          onClick={() => setPeople((list) => list.filter((p) => p.key !== card.key))}
                        >
                          <X className="size-4" />
                        </Button>
                      )}
                    </div>
                  ) : (
                    <p className="font-medium text-primary">
                      {card.name}
                      {card.kid && <span className="font-normal text-tertiary"> · Child</span>}
                    </p>
                  )}
                  <div role="group" aria-label={`Answer for ${who}`} className="flex flex-wrap gap-2">
                    {allAnswers.map(({ value, label: text }) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={a === value}
                        onClick={() => update(card.key, { answer: value, follows: false })}
                        className={cx(
                          "min-h-9 cursor-pointer rounded-full border px-3 text-sm transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11",
                          a === value
                            ? "border-brand-solid bg-brand-primary font-medium text-brand-secondary"
                            : "border-secondary bg-primary text-primary hover:border-primary",
                        )}
                      >
                        {text}
                      </button>
                    ))}
                    {card.saved === "waitlist" && a === "yes" && <span className="self-center text-sm text-tertiary">On the waitlist</span>}
                  </div>
                  {(card.editable || !card.id) && !asking && (
                    <Input
                      type="email"
                      aria-label={`Email for ${who}`}
                      placeholder={`${card.name.trim() ? `${firstName(card.name)}'s` : "Their"} email (optional)`}
                      value={card.email}
                      onChange={(value) => update(card.key, { email: value })}
                      autoComplete="off"
                      maxLength={254}
                    />
                  )}
                  {coming && personQuestions(card.answers, (next) => update(card.key, { answers: next }), who)}
                  {exchangeOpen && coming && (
                    <Checkbox
                      isSelected={card.join}
                      onChange={(on) => update(card.key, { join: on })}
                      label={<span className="font-normal">In the gift exchange</span>}
                    />
                  )}
                  {exchange && !everyone && (exchangeOpen ? coming && card.join : exchange.drawn ? card.join : exchangeOnly && a === "yes") && (
                    <div className="flex flex-col gap-3">
                      <Input label="Wishlist" value={card.wishlistUrl} onChange={(v) => update(card.key, { wishlistUrl: v })} />
                      <TextArea label="Gift ideas" value={card.giftIdeas} onChange={(v) => update(card.key, { giftIdeas: v })} rows={2} maxLength={1000} />
                      {exchange.mailed && (
                        <AddressFields label="Shipping address" value={card.address} onChange={(v) => update(card.key, { address: v })} />
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {room > 0 && !noParty && (
              <button
                type="button"
                onClick={() => {
                  setError("");
                  const key = `new${nextKey.current++}`;
                  setPeople((list) => [
                    ...list,
                    {
                      key,
                      name: "",
                      unnamed: true,
                      kid: false,
                      email: "",
                      editable: true,
                      answer: attending ? answer : null,
                      follows: true,
                      saved: null,
                      answers: {},
                      join: exchangeOpen,
                      wishlistUrl: "",
                      giftIdeas: "",
                      address: "",
                    },
                  ]);
                }}
                className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-primary text-sm font-medium text-brand-tertiary transition outline-none hover:border-brand-solid hover:bg-primary_hover focus-visible:ring-2 focus-visible:ring-brand-solid"
              >
                <Plus aria-hidden="true" className="size-4" />
                Add a person
              </button>
            )}
            {people.some((p) => (p.editable || !p.id) && p.email.trim()) && (
              <p className="text-sm text-tertiary">Anyone with an email gets their own invitation updates.</p>
            )}
          </fieldset>
        )}

        {anyoneComing && onceQuestions.length > 0 && (
          <QuestionFields
            questions={onceQuestions}
            answers={replies}
            onChange={(id, value) => {
              setError("");
              setReplies((current) => ({ ...current, [id]: value }));
            }}
            people={[]}
          />
        )}

        {showSignup && signup && (
          <fieldset className="flex flex-col gap-3 rounded-xl bg-sunshine-50 dark:bg-sunshine-400/10 p-4">
            <legend className="sr-only">{signup.title}</legend>
            <div>
              <p className="font-medium text-primary">{mealTrain ? "Pick a day" : "I'll bring…"}</p>
              {mealTrain && <p className="text-sm text-tertiary">You&apos;ll see the drop-off address once you send.</p>}
            </div>
            {rows.length === 0 ? (
              <p className="text-sm text-tertiary">The host hasn&apos;t added anything to sign up for yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {rows.map((row) => {
                  const picked = picks.has(row.id);
                  const open = rowIsOpen(row);
                  const status = row.passed && !row.mine ? "Over" : row.mine ? "Yours" : spotsLabel(row);
                  return (
                    <li key={row.id} className="flex flex-col gap-2">
                      <Checkbox
                        isSelected={picked}
                        isDisabled={!picked && !open}
                        onChange={(on) => togglePick(row.id, on)}
                        label={<span className="font-medium text-primary">{rowName(row)}</span>}
                        hint={[status, row.bringing.length > 0 ? `Bringing: ${row.bringing.join(", ")}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      />
                      {picked && (
                        <div className="pl-6">
                          <Input
                            aria-label={`What you're ${mealTrain ? "making" : "bringing"} for ${rowName(row)}`}
                            value={picks.get(row.id) ?? ""}
                            onChange={(value) => setPicks((current) => new Map(current).set(row.id, value))}
                            maxLength={MAX_CLAIM_NOTE_LENGTH}
                            placeholder={mealTrain ? "What you're making" : "What you're bringing"}
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>
        )}

        {everyone && attending && exchange?.mailed && !asking && (
          <AddressFields
            label="Shipping address"
            value={address}
            onChange={setAddress}
            isRequired
            hint={addressFieldHint(exchange.addresses ?? "guests")}
          />
        )}

        {everyone && attending && !asking && !guest?.wishlistUrl && !guest?.giftIdeas && (
          <p className="rounded-xl bg-secondary p-3 text-sm text-secondary">
            Everyone gives everyone. You&apos;ll add your wishlist after you RSVP.
          </p>
        )}

        {exchange && !everyone && !asking && (attending || exchangeOnly) && answer !== "no" && (
          <fieldset className="flex flex-col gap-4 rounded-xl bg-mint-50 dark:bg-mint-500/10 p-4">
            <legend className="sr-only">Gift exchange</legend>
            {canChooseJoin ? (
              <Checkbox
                isSelected={join}
                onChange={setJoin}
                label={<span className="font-medium">Join the gift exchange</span>}
              />
            ) : exchange.drawn && !alreadyIn ? (
              <p className="text-sm text-secondary">
                Names have been drawn. Ask the host if you&apos;d like to join.
              </p>
            ) : (
              <p className="font-medium text-primary">Your gift exchange details</p>
            )}
            {inExchange && (
              <>
                <Input
                  label="Your wishlist"
                  value={wishlistUrl}
                  onChange={setWishlistUrl}
                  placeholder="regibee.com/r/your-wishlist or any store's list"
                  hint="Only the person who draws you sees it."
                />
                <TextArea
                  label="Gift ideas"
                  value={giftIdeas}
                  onChange={setGiftIdeas}
                  rows={2}
                  maxLength={1000}
                  placeholder="Cozy socks (size M), anything with cats, a good mystery novel"
                />
                {exchange.mailed && (
                  <AddressFields
                    label="Shipping address"
                    value={address}
                    onChange={setAddress}
                    isRequired
                    hint="Only the person who draws you sees it."
                  />
                )}
              </>
            )}
          </fieldset>
        )}

        {/* The message goes to the comments for guests and hosts to see, or to
            the hosts alone. The choice sits on the label's row, beside the box it's about. */}
        <div className="relative">
          <TextArea
            label={publicMessage && !asking ? "Message" : "Message to the host"}
            value={message}
            onChange={setMessage}
            rows={2}
            maxLength={privateMessage ? 1000 : MAX_COMMENT_LENGTH}
            placeholder={answer === "no" ? "Sorry to miss it! Have a great time." : mealTrain ? "Happy to help!" : "Congrats! Can't wait."}
          />
          {publicMessage && !asking && (
            <AudienceButton<RsvpMessageAudience>
              value={privateMessage ? "hosts" : "comments"}
              options={RSVP_MESSAGE_AUDIENCE_OPTIONS}
              title={RSVP_MESSAGE_AUDIENCE_TITLE}
              ariaLabel={rsvpMessageAudienceLabel(privateMessage ? "hosts" : "comments")}
              onChange={(next) => setPrivateMessage(next === "hosts")}
              showLabel
              small
              savesOnChange={false}
              className="absolute -top-1 right-0"
            />
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}

        <div ref={sendRef} className="flex flex-wrap gap-2">
          {ready && (
            <style href="rsvp-send" precedence="default">
              {SEND_CSS}
            </style>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={sending}
            className={cx(ACCENT_BUTTON, "min-h-12 flex-1 !px-6 !text-md", ready && "rsvp-send")}
          >
            <span className="relative inline-flex items-center gap-1.5">
              {sending && <Loader2 className="size-4 animate-spin" />}
              {sending ? "Sending…" : asking ? "Ask to join" : noParty ? "Send" : sendRsvpLabel(1 + people.length)}
            </span>
          </Button>
          {responded && (
            <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={sending}>
              Cancel
            </Button>
          )}
        </div>
        {signedOut && <AgreeToTerms by="sending this" />}
      </form>
    </section>
  );
}

/** Someone whose answers the answered RSVP shows: the guest, or someone in their family coming. */
interface AnswerPerson {
  id: string;
  name: string;
  answers: RsvpAnswers;
  /** The guest whose link it is. */
  me: boolean;
}

/**
 * The family's answers as one set, the way the question fields read them: a
 * question asked once has the guest's answer (everyone coming shares it),
 * and a question asked for each person has a list, one answer per person in
 * order.
 */
function combineAnswers(questions: RsvpQuestion[], people: AnswerPerson[]): RsvpAnswers {
  const combined: RsvpAnswers = {};
  for (const q of questions) {
    if (isNamesQuestion(q)) continue;
    if (q.per === "person") {
      combined[q.id] = people.map((p) => personAnswer(p.answers, q.id, 0)) as string[] | string[][];
    } else {
      const value = people.find((p) => p.answers[q.id] !== undefined)?.answers[q.id];
      if (value !== undefined) combined[q.id] = value;
    }
  }
  return combined;
}

/**
 * The family's answers to the host's questions, after they RSVP. Every
 * question that applies shows, so they see what they skipped and what the
 * host added later. With their link and RSVPs still open, they can fill in or
 * change everyone's answers here without redoing the whole RSVP.
 */
function YourAnswers({
  questions,
  people,
  token,
  signedOut,
  slug,
  saveAction,
  editing,
  onEditingChange: setEditing,
  onSaved,
}: {
  questions: RsvpQuestion[];
  /** The guest if they're coming, then everyone in their family coming. */
  people: AnswerPerson[];
  /** The guest's token, or null when they can't change their answers. */
  token: string | null;
  /** Asks them to agree to the terms: a host may have filled in their RSVP, so they never sent the form. */
  signedOut: boolean;
  slug: string;
  saveAction: (input: RsvpAnswersInput) => Promise<{ error: string | null }>;
  /** The card's edit control opens the form, so the card holds whether it's open. */
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  onSaved: (answers: RsvpAnswers) => void;
}) {
  const asked = questions.filter((q) => !isNamesQuestion(q));
  const answers = combineAnswers(asked, people);
  const [replies, setReplies] = useState<RsvpAnswers>(answers);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  if (people.length === 0) return null;
  // Each answer for each person names them when there's more than one.
  const named = people.length > 1 ? people.map((p) => (p.me ? "You" : p.name)) : [];
  const rows = answerRows(asked, answers, people.length, "You", named, null);
  // Read-only, an unanswered question has nothing to show.
  const shown = token ? rows : rows.filter((row) => row.value);
  const required = missingAnswers(asked, answers, people.length, named, false).filter((q) => q.required).length;
  const labels = people.map((p) => (p.me ? "you" : p.name));

  if (editing) {
    const save = async (event: React.FormEvent) => {
      event.preventDefault();
      // The same check the server makes, so a missing answer shows at once.
      const checked = readAnswers(asked, replies, people.length, named);
      if ("error" in checked) {
        setError(checked.error);
        return;
      }
      const once = Object.fromEntries(asked.filter((q) => q.per !== "person" && checked.answers[q.id] !== undefined).map((q) => [q.id, checked.answers[q.id]]));
      const ownOf = (i: number) =>
        Object.fromEntries(asked.filter((q) => q.per === "person").map((q) => [q.id, [personAnswer(checked.answers, q.id, i)]])) as RsvpAnswers;
      const me = people.findIndex((p) => p.me);
      setSending(true);
      setError("");
      const result = await answerFrom(saveAction({
        slug,
        token: token ?? "",
        answers: { ...once, ...(me >= 0 ? ownOf(me) : {}) } as RsvpAnswers,
        people: people.flatMap((p, i) => (p.me ? [] : [{ id: p.id, answers: ownOf(i) }])),
      }));
      setSending(false);
      if (result.error) {
        setError(result.error);
        return;
      }
      onSaved({ ...once, ...(me >= 0 ? ownOf(me) : {}) } as RsvpAnswers);
      setEditing(false);
    };
    return (
      <form onSubmit={save} aria-label="Your answers" className="mt-4 flex flex-col gap-4">
        <QuestionFields
          questions={asked}
          answers={replies}
          onChange={(id, value) => {
            setError("");
            setReplies((current) => ({ ...current, [id]: value }));
          }}
          people={labels}
          named={named}
        />
        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={sending} className={ACCENT_BUTTON}>
            <span className="inline-flex items-center gap-1.5">
              {sending && <Loader2 className="size-4 animate-spin" />}
              {sending ? "Saving…" : "Save answers"}
            </span>
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={sending}
            onClick={() => {
              // The form opens next time on the answers as saved.
              setReplies(answers);
              setEditing(false);
              setError("");
            }}
          >
            Cancel
          </Button>
        </div>
        {signedOut && <AgreeToTerms by="sending this" align="start" />}
      </form>
    );
  }

  if (shown.length === 0) return null;
  return (
    <>
      <dl className="flex flex-col gap-3">
        {shown.map((row) => (
          <DetailRow key={row.id} label={row.label}>
            {row.parts ? (
              <ul className="flex flex-wrap gap-1.5">
                {row.parts.map((part, i) => (
                  <li key={i} className="rounded-full border border-secondary px-2.5 py-0.5">
                    <span className="text-tertiary">{part.who}</span> {part.text}
                  </li>
                ))}
              </ul>
            ) : (
              (row.value ?? <span className="text-tertiary italic">Not answered</span>)
            )}
          </DetailRow>
        ))}
      </dl>
      {token && required > 0 && (
        <Button size="sm" onClick={() => setEditing(true)} className="self-start">
          {`Answer ${required} ${required === 1 ? "question" : "questions"}`}
        </Button>
      )}
    </>
  );
}

/** One detail on the answered RSVP: a small label over its value. */
function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-tertiary">{label}</dt>
      <dd className="mt-1 text-sm text-primary">{children}</dd>
    </div>
  );
}

/** The answer as a round mark beside the answered RSVP's heading. "Yes" takes the invitation's accent. */
function StatusMark({ status }: { status: Shown }) {
  const Icon = status === "yes" ? Check : status === "maybe" ? CircleHelp : status === "waitlist" ? Clock : X;
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex size-10 shrink-0 items-center justify-center rounded-full",
        status === "yes"
          ? cx("bg-brand-solid text-primary_on-brand", "in-[.invitation-accent]:bg-(--invitation-accent) in-[.invitation-accent]:text-(--invitation-on-accent)")
          : status === "maybe" || status === "waitlist"
            ? "bg-warning-secondary text-fg-warning-primary"
            : "bg-secondary text-fg-quaternary",
      )}
    >
      <Icon className="size-5" strokeWidth={2.5} />
    </span>
  );
}

/** A family member's answer as a small colored badge. */
const STATUS_BADGE: Record<Shown, string> = {
  yes: "bg-success-secondary text-success-primary",
  maybe: "bg-warning-secondary text-warning-primary",
  no: "bg-secondary text-tertiary",
  waitlist: "bg-warning-secondary text-warning-primary",
  requested: "bg-secondary text-tertiary",
  declined: "bg-secondary text-tertiary",
};

// With a mouse, the pencil shows while the pointer is over the card, on
// keyboard focus and while its menu is open. Touch screens can't hover, so
// there it always shows.
const EDIT_BUTTON =
  "[@media(hover:hover)]:opacity-0 group-hover/answered:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 -mt-0.5 -mr-1.5 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-tertiary transition outline-none hover:bg-primary_hover hover:text-secondary focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:size-11";

/**
 * The answered RSVP's one edit control, a small pencil, since changing an
 * answer is rare. It shows on hover (EDIT_BUTTON). With answers to edit, it opens a menu: changing the RSVP
 * emails the host again, and editing the answers alone doesn't.
 */
function EditAnswered({
  changeLabel,
  onChange,
  onEditAnswers,
}: {
  changeLabel: string;
  onChange: () => void;
  onEditAnswers: (() => void) | null;
}) {
  if (!onEditAnswers) {
    return (
      <Tooltip title={changeLabel} placement="bottom">
        <AriaButton aria-label={changeLabel} onPress={onChange} className={EDIT_BUTTON}>
          <Pencil aria-hidden="true" className="size-4" />
        </AriaButton>
      </Tooltip>
    );
  }
  return (
    <Dropdown.Root>
      <AriaButton aria-label="Edit" className={EDIT_BUTTON}>
        <Pencil aria-hidden="true" className="size-4" />
      </AriaButton>
      <Dropdown.Popover placement="bottom end" className="w-60">
        <Dropdown.Menu
          aria-label="Edit"
          selectionMode="none"
          onAction={(key) => (key === "answers" ? onEditAnswers() : onChange())}
        >
          <Dropdown.Item id="rsvp" icon={CalendarCheck} label={changeLabel} />
          <Dropdown.Item id="answers" icon={ListChecks} label="Edit answers" />
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  );
}

/** A question's name above its answers, with a star when it's required. */
function QuestionLegend({ question, small = false }: { question: RsvpQuestion; small?: boolean }) {
  return (
    <legend className={cx("mb-1.5 text-sm", small ? "text-tertiary" : "font-medium text-secondary")}>
      {question.label}
      {question.required && (
        <>
          <span aria-hidden="true" className="ml-0.5 text-brand-tertiary">*</span>
          <span className="sr-only"> (required)</span>
        </>
      )}
    </legend>
  );
}

/**
 * The choices of a choose-one or choose-any question, as buttons that stay
 * pressed. With "Other", a last button opens a field for the guest's own answer.
 */
function ChoiceChips({
  question,
  label,
  value,
  onChange,
}: {
  question: RsvpQuestion;
  /** Read out for the group: the question, and who it's for. */
  label: string;
  value: string | string[];
  onChange: (value: string | string[]) => void;
}) {
  const many = question.type === "many";
  const picks = (Array.isArray(value) ? value : value ? [value] : []).filter(Boolean);
  const own = picks.find((p) => !question.options.includes(p)) ?? "";
  const [otherOpen, setOtherOpen] = useState(Boolean(own));
  const chosen = picks.filter((p) => question.options.includes(p));
  const toggle = (option: string) => {
    if (!many) {
      setOtherOpen(false);
      onChange(chosen.includes(option) ? "" : option);
      return;
    }
    const next = chosen.includes(option) ? chosen.filter((p) => p !== option) : [...chosen, option];
    onChange(question.options.filter((o) => next.includes(o)).concat(own ? [own] : []));
  };
  const setOwn = (text: string) => onChange(many ? [...chosen, ...(text ? [text] : [])] : text);
  const chip = (pressed: boolean) =>
    cx(
      "min-h-10 cursor-pointer rounded-full border px-3.5 text-sm transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11",
      pressed
        ? "border-brand-solid bg-brand-primary font-medium text-brand-secondary"
        : "border-secondary bg-primary text-primary hover:border-primary",
    );

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {question.options.map((option) => (
          <button key={option} type="button" aria-pressed={chosen.includes(option)} onClick={() => toggle(option)} className={chip(chosen.includes(option))}>
            {option}
          </button>
        ))}
        {question.other && (
          <button
            type="button"
            aria-pressed={otherOpen}
            onClick={() => {
              const open = !otherOpen;
              setOtherOpen(open);
              // One choice: Other takes the place of a picked choice.
              if (!many) onChange(open ? own : "");
              else if (!open) onChange(chosen);
            }}
            className={chip(otherOpen)}
          >
            Other
          </button>
        )}
      </div>
      {otherOpen && (
        <Input
          aria-label={`${label}: your own answer`}
          placeholder="Your answer"
          value={own}
          onChange={setOwn}
          maxLength={MAX_OPTION_LENGTH}
          autoFocus
        />
      )}
    </div>
  );
}

/** One answer to a question: its choices as buttons, or a short answer. */
function AnswerField({
  question,
  value,
  onChange,
  label,
}: {
  question: RsvpQuestion;
  value: string | string[];
  onChange: (value: string | string[]) => void;
  /** Read out for the field: the question, and who it's for. */
  label: string;
}) {
  if (isChoice(question)) return <ChoiceChips question={question} label={label} value={value} onChange={onChange} />;
  const text = typeof value === "string" ? value : "";
  return question.kind === "diet" ? (
    <TextArea aria-label={label} value={text} onChange={onChange} rows={2} maxLength={MAX_ANSWER_LENGTH} placeholder="Vegetarian, no nuts" />
  ) : (
    <Input aria-label={label} value={text} onChange={onChange} maxLength={MAX_ANSWER_LENGTH} />
  );
}

/** The plus-ones' names from the old names question, for an RSVP from before names were saved. */
function legacyPlusOnes(questions: RsvpQuestion[], answers: RsvpAnswers): string[] {
  const plusOnes = questions.find(isNamesQuestion);
  const value = plusOnes ? answers[plusOnes.id] : undefined;
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/**
 * The host's RSVP questions as a list, for a guest changing their answers
 * after they RSVP'd, and for the questions asked once on the RSVP form. A
 * question for each person asks each of `people`, by name. An RSVP from before
 * names were saved still has the old plus-ones' names question.
 */
function QuestionFields({
  questions,
  answers,
  onChange,
  people,
  named = [],
}: {
  questions: RsvpQuestion[];
  answers: RsvpAnswers;
  onChange: (id: string, value: string | string[] | string[][]) => void;
  /** Who each person is, in order: "you" or the family's people, then the others. */
  people: string[];
  /** A family's people going, by name. Plus-ones are only the others. */
  named?: string[];
}) {
  const count = Math.max(people.length, 1);
  const setPerson = (question: RsvpQuestion, length: number, index: number, value: string | string[]) => {
    const next = Array.from({ length }, (_, i) => personAnswer(answers, question.id, i));
    next[index] = value;
    onChange(question.id, next as string[] | string[][]);
  };

  return (
    <div className="flex flex-col gap-4">
      {questions.map((question) => {
        if (isNamesQuestion(question)) {
          const extra = plusOneCount(count, named.length);
          if (extra === 0) return null;
          // In a family, the names asked for are the others they bring.
          const first = Math.max(named.length, 1) + 1;
          return (
            <fieldset key={question.id} className="flex flex-col gap-2">
              <QuestionLegend question={question} />
              {Array.from({ length: extra }, (_, i) => personAnswer(answers, question.id, i)).map((name, i) => (
                <Input
                  key={i}
                  aria-label={`Name of guest ${i + first}`}
                  placeholder={`Guest ${i + first}'s name`}
                  value={typeof name === "string" ? name : ""}
                  onChange={(value) => setPerson(question, extra, i, value)}
                  maxLength={MAX_NAME_LENGTH}
                />
              ))}
            </fieldset>
          );
        }
        if (question.per === "person" && count > 1) {
          return (
            <fieldset key={question.id} className="flex flex-col gap-3">
              <QuestionLegend question={question} />
              {people.map((person, i) => (
                <div key={i} className="flex flex-col gap-1.5">
                  <p aria-hidden="true" className="text-sm text-tertiary">
                    For {person}
                  </p>
                  <AnswerField
                    question={question}
                    value={personAnswer(answers, question.id, i)}
                    onChange={(value) => setPerson(question, count, i, value)}
                    label={`${question.label}, for ${person}`}
                  />
                </div>
              ))}
            </fieldset>
          );
        }
        // Alone, a question for each person is one answer, kept as a list of one.
        const alone = question.per === "person";
        const value = alone ? personAnswer(answers, question.id, 0) : ((answers[question.id] as string | string[] | undefined) ?? "");
        return (
          <fieldset key={question.id} className="flex flex-col">
            <QuestionLegend question={question} />
            <AnswerField
              question={question}
              value={value}
              onChange={(next) => (alone ? setPerson(question, 1, 0, next) : onChange(question.id, next))}
              label={question.label}
            />
          </fieldset>
        );
      })}
    </div>
  );
}
