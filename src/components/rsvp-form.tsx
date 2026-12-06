"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleHelp, Loader2, Pencil, X } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import { Button } from "@/components/ui/button";
import { ACCENT_BUTTON } from "@/lib/invitation-style";
import { Input } from "@/components/base/input/input";
import { QuantityField } from "@/components/base/input/quantity-field";
import { TextArea } from "@/components/base/textarea/textarea";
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
  answerLabel,
  answerRows,
  isChoice,
  isNamesQuestion,
  missingAnswers,
  personAnswer,
  personName,
  plusOneCount,
  readAnswers,
  type RsvpAnswers,
  type RsvpQuestion,
} from "@/lib/rsvp-questions";
import { MAX_COMMENT_LENGTH } from "@/lib/event-guest-list";
import { cx } from "@/lib/utils/cx";
import { RsvpWishlistStep, type RsvpWishlist } from "@/components/rsvp-wishlist-step";
import { HouseholdPicker } from "@/components/household-picker";
import {
  comingLine,
  extraSpots,
  goingMembers,
  greetingName,
  initialGoing,
  isHousehold,
  type HouseholdMember,
} from "@/lib/households";
import type { RsvpGuest } from "@/lib/invitation-page-types";
import { SECTION_CARD } from "@/lib/invitation-style";

type Answer = "yes" | "maybe" | "no";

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
  ) => Promise<{ error: string | null; token?: string; waitlisted?: boolean; requested?: boolean }>;
  saveAnswersAction?: (input: RsvpAnswersInput) => Promise<{ error: string | null }>;
}

function rowName(row: Pick<GuestSignupRow, "label" | "slotDate">) {
  return row.slotDate ? `${formatSlotDate(row.slotDate)}: ${row.label}` : row.label;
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
}: RsvpFormProps) {
  const router = useRouter();
  // Everyone gives everyone: everyone who's coming takes part, with a wishlist.
  const everyone = exchange?.kind === "everyone";
  // Mailed gifts: there's no get-together, so the exchange is the whole event.
  const exchangeOnly = Boolean(exchange?.mailed);
  // No party to come to: no party size, and answers that fit.
  const noParty = exchangeOnly || mealTrain;
  const rows = signup?.rows ?? [];
  // The rows this guest has, with what they're bringing.
  const minePicks = () => new Map(rows.filter((r) => r.mine).map((r) => [r.id, r.mine?.note ?? ""]));
  const [picks, setPicks] = useState<Map<string, string>>(minePicks);
  // The answer just sent, shown until the refreshed page brings it back.
  const [saved, setSaved] = useState<{
    status: Shown;
    partySize: number;
    kidsCount: number;
    note: string | null;
    inExchange: boolean;
    picks: Map<string, string>;
    answers: RsvpAnswers;
    /** A family's people going, by id. */
    going: string[];
    /** Only the answers to the questions changed, so there's no thanks line. */
    answersOnly?: boolean;
  } | null>(null);
  // A family's invitation: the guest picks which of its people are coming
  // (src/lib/households.ts). Not for an event with no get-together.
  const members: HouseholdMember[] = !noParty && guest?.members && isHousehold(guest.members) ? guest.members : [];
  const household = members.length > 0;
  const current =
    saved ??
    (guest && guest.status !== "pending"
      ? {
          status: guest.status as Shown,
          partySize: guest.partySize,
          kidsCount: guest.kidsCount ?? 0,
          note: guest.note,
          inExchange: Boolean(guest.inExchange),
          picks: minePicks(),
          answers: guest.answers ?? {},
          going: goingMembers(members).map((m) => m.id),
        }
      : null);
  const responded = current?.status ?? null;
  const [editing, setEditing] = useState(!responded);
  // Someone on the waitlist said yes, so the form starts on Going.
  const [answer, setAnswer] = useState<Answer | null>(
    responded === "waitlist" ? "yes" : responded === "requested" || responded === "declined" ? null : responded,
  );
  // "Ask to join": someone on the plain link sends a request, which a host
  // approves. They can't send a no: there's nothing to say no to yet.
  const asking = askToJoin && !guest;
  // RSVPs closed for good: the day passed, the host closed them, or the event is cancelled.
  const locked = passed || Boolean(closed);
  // A host may have lowered this guest's limit since they answered.
  const [partySize, setPartySize] = useState(
    String(Math.min(Math.max(guest?.partySize ?? 1, 1), Math.max(maxPartySize, 1))),
  );
  const [kids, setKids] = useState(String(guest?.kidsCount ?? 0));
  // A family: who's going, and how many others they bring when the host allows it.
  const extraLimit = extraSpots(maxPartySize, members.length);
  const [going, setGoing] = useState<string[]>(() => initialGoing(members));
  const [extras, setExtras] = useState(() =>
    Math.min(Math.max((guest?.partySize ?? 0) - goingMembers(members).length, 0), extraLimit),
  );
  const [extraKids, setExtraKids] = useState(() =>
    Math.max((guest?.kidsCount ?? 0) - goingMembers(members).filter((m) => m.kid).length, 0),
  );
  const goingPeople = members.filter((m) => going.includes(m.id));
  const named = goingPeople.map((m) => m.name);
  const [note, setNote] = useState(guest?.note ?? "");
  // The private note sits behind a link, since most people only want to say
  // something to everyone. It starts open when there's one already.
  const [noteOpen, setNoteOpen] = useState(Boolean(guest?.note));
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // New guests join the exchange unless they say otherwise.
  const [join, setJoin] = useState(guest?.status === "pending" || !guest ? true : Boolean(guest.inExchange));
  const [wishlistUrl, setWishlistUrl] = useState(guest?.wishlistUrl ?? "");
  const [giftIdeas, setGiftIdeas] = useState(guest?.giftIdeas ?? "");
  const [address, setAddress] = useState(guest?.shippingAddress ?? "");
  // Answers to the host's questions.
  const [replies, setReplies] = useState<RsvpAnswers>(guest?.answers ?? {});
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  // The token a new guest gets back from their RSVP, before the page reloads with it.
  const [newToken, setNewToken] = useState<string | null>(null);
  const allAnswers = exchangeOnly ? EXCHANGE_ANSWERS : mealTrain ? MEAL_TRAIN_ANSWERS : PARTY_ANSWERS;
  const answers = asking ? allAnswers.filter((a) => a.value !== "no") : allAnswers;
  const question = exchangeOnly ? "are you in?" : mealTrain ? "can you help?" : "can you make it?";
  const heading = asking
    ? "Ask to join"
    : guest
      ? `Hi ${greetingName(guest.name, members)}, ${question}`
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
    const size = current.partySize;
    return (
      <section aria-labelledby="rsvp-heading" className={cx("rounded-2xl border border-secondary p-5", SECTION_CARD)}>
        <h2 id="rsvp-heading" className="font-display text-xl font-semibold">
          {SUMMARY[current.status]}
        </h2>
        <p className="mt-1 text-tertiary">
          {current.status === "requested"
            ? `You asked to come${!noParty && size > 1 ? ` with ${size} people` : ""}. We'll email you when the host answers.`
            : "Get in touch with the host if you think this was a mistake."}
        </p>
      </section>
    );
  }

  if (current && !editing) {
    const size = current.partySize;
    const kidsText = askKids && current.kidsCount > 0 ? `, ${current.kidsCount} ${current.kidsCount === 1 ? "kid" : "kids"}` : "";
    const signedUp = rows
      .filter((row) => current.picks.has(row.id))
      .map((row) => describeClaim({ label: row.label, slotDate: row.slotDate, note: current.picks.get(row.id) || null }));
    const changeLabel =
      exchange && current.inExchange && !everyone
        ? "Change your answer or wishlist"
        : signup && current.status !== "no"
          ? "Change RSVP or sign-ups"
          : "Change RSVP";
    return (
      <section aria-labelledby="rsvp-heading" className={cx("rounded-2xl border border-secondary p-5", SECTION_CARD)}>
        {/* Changing an answer is rare, so it's a small pencil beside the heading, not a button in the card. */}
        <div className="flex items-start justify-between gap-3">
          <h2 id="rsvp-heading" className="font-display text-xl font-semibold">
            {exchangeOnly
              ? current.status === "yes"
                ? "You're in the gift exchange"
                : "You're sitting this one out"
              : mealTrain
                ? current.status === "yes"
                  ? "You're signed up to help"
                  : "You're sitting this one out"
                : `${SUMMARY[current.status]}${current.status !== "no" && size > 1 ? ` (${size} people${kidsText})` : ""}`}
          </h2>
          {!locked && (
            <Tooltip title={changeLabel} placement="bottom">
              <AriaButton
                aria-label={changeLabel}
                onPress={() => setEditing(true)}
                className="-mt-0.5 -mr-1.5 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-tertiary transition outline-none hover:bg-primary_hover hover:text-secondary focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:size-11"
              >
                <Pencil aria-hidden="true" className="size-4" />
              </AriaButton>
            </Tooltip>
          )}
        </div>
        {household && current.status !== "no" && comingLine(members, current.going, current.partySize) && (
          <p className="mt-1 text-secondary">{comingLine(members, current.going, current.partySize)}</p>
        )}
        {/* The thanks shows only right after saving. On a later visit the heading says it all. */}
        {current.status === "waitlist" ? (
          <p className="mt-1 text-tertiary">The event is full. If a spot opens up, you&apos;re in.</p>
        ) : saved && !saved.answersOnly ? (
          <p className="mt-1 text-tertiary">
            {current.status === "no" ? "Thanks for letting the host know." : "Thanks! The host has your answer."}
          </p>
        ) : null}
        {closed === "deadline" && (
          <p className="mt-1 text-sm text-tertiary">
            RSVPs are closed. To change your answer, get in touch with the host.
          </p>
        )}
        {exchange && !everyone && !exchangeOnly && current.status !== "no" && (
          <p className="mt-2 text-sm text-secondary">
            {current.inExchange ? "You're in the gift exchange." : "You're not in the gift exchange."}
          </p>
        )}
        {exchange && !everyone && current.inExchange && !exchange.drawn && (
          <p className="mt-1 text-sm text-tertiary">We&apos;ll email you when names are drawn.</p>
        )}
        {current.status !== "no" && questions.length > 0 && (
          <YourAnswers
            questions={questions}
            answers={current.answers}
            partySize={Math.max(current.partySize, 1)}
            named={members.filter((m) => current.going.includes(m.id)).map((m) => m.name)}
            // A guest changes their answers on their own link. Once RSVPs
            // close, they only see them.
            token={locked ? null : (token ?? newToken)}
            slug={slug}
            saveAction={saveAnswersAction}
            onSaved={(next) => {
              setReplies(next);
              setSaved({ ...current, answers: next, answersOnly: true });
            }}
          />
        )}
        {signedUp.length > 0 && (
          <div className="mt-3">
            <p className="text-sm font-medium text-primary">You signed up for</p>
            <ul className="mt-1 list-disc pl-5 text-sm text-secondary">
              {signedUp.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        {current.note && (
          <p className="mt-3 text-sm whitespace-pre-line text-secondary">Your private note: {current.note}</p>
        )}
        {/* The wishlist comes after the RSVP, as its own quieter part. */}
        {everyone && current.status !== "no" && wishlist && (
          <RsvpWishlistStep slug={slug} token={token ?? newToken ?? ""} {...wishlist} />
        )}
      </section>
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
  // A family picks its people instead, and counts kids from them.
  const showPartySize = !noParty && !household && maxPartySize > 1 && attending;
  const showKids = askKids && attending && !noParty && !household;
  // A request picks sign-ups and joins the exchange once it's approved, from the guest's own link.
  const showSignup = Boolean(signup) && attending && !asking;
  // After the draw nobody joins or leaves here, but people in it can still
  // update their wishlist and address.
  const alreadyIn = Boolean(guest?.inExchange);
  const canChooseJoin = Boolean(exchange) && !everyone && !exchangeOnly && !exchange?.drawn && attending;
  const inExchange = exchange
    ? everyone
      ? attending
      : exchange.drawn
        ? alreadyIn
        : exchangeOnly
          ? answer === "yes"
          : attending && join
    : false;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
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
    if (exchange?.mailed && inExchange && !address.trim()) {
      setError("Add a shipping address.");
      return;
    }
    if (mealTrain && answer === "yes" && picks.size === 0) {
      setError("Pick at least one day you can help.");
      return;
    }
    if (household && attending && goingPeople.length === 0) {
      setError("Pick who's coming, or choose Can't go.");
      return;
    }
    const size = household ? goingPeople.length + extras : showPartySize ? Number(partySize) : 1;
    const kidsCount = household
      ? goingPeople.filter((m) => m.kid).length + (askKids ? Math.min(extraKids, extras) : 0)
      : showKids
        ? Math.min(Number(kids), size)
        : 0;
    // The same check the server makes, so a missing answer shows at once.
    const checked = attending && questions.length > 0 ? readAnswers(questions, replies, size, named) : { answers: {} };
    if ("error" in checked) {
      setError(checked.error);
      return;
    }
    setSending(true);
    setError("");
    const result = await submitAction({
      slug,
      token,
      name: guest ? undefined : name,
      email: guest ? undefined : email,
      status: answer,
      partySize: size,
      kidsCount,
      ...(household ? { going: answer === "no" ? [] : going } : {}),
      note,
      ...(publicMessage && !asking && message.trim() ? { publicMessage: message } : {}),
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
      answers: checked.answers,
    });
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
    setSaved({
      status: result.requested ? "requested" : result.waitlisted ? "waitlist" : answer,
      partySize: answer === "no" ? 0 : size,
      kidsCount: answer === "no" ? 0 : kidsCount,
      going: answer === "no" ? [] : going,
      note: note.trim() || null,
      inExchange,
      picks: answer === "no" ? new Map() : new Map(picks),
      answers: checked.answers,
    });
    if (answer === "no") setPicks(new Map());
    // The message is in the comments now. Another RSVP starts a new one.
    setMessage("");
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

  return (
    <section aria-labelledby="rsvp-heading" className={cx("rounded-2xl border border-secondary p-5", SECTION_CARD)}>
      <h2 id="rsvp-heading" className="font-display text-xl font-semibold">{heading}</h2>
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
        <div
          role="group"
          aria-label="Your answer"
          className={cx("grid gap-2", answers.length === 3 ? "grid-cols-3" : "grid-cols-2")}
        >
          {answers.map(({ value, label, icon: Icon }) => (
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
              {label}
            </button>
          ))}
        </div>
        {spotsText && <p className="-mt-2 text-sm text-tertiary">{spotsText}</p>}

        {!guest && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Your name" name="name" value={name} onChange={setName} isRequired autoComplete="name" />
            <Input
              label="Email"
              name="email"
              type="email"
              value={email}
              onChange={setEmail}
              isRequired
              autoComplete="email"
              hint={asking ? "We'll email you when the host answers." : "We'll send your RSVP and a link to change it."}
            />
          </div>
        )}

        {(showPartySize || showKids) && (
          <div className={cx("grid gap-4", showPartySize && showKids && "sm:grid-cols-2")}>
            {showPartySize && (
              <QuantityField
                label="How many people, including you?"
                value={Number(partySize)}
                onChange={(value) => {
                  setPartySize(String(value));
                  if (Number(kids) > value) setKids(String(value));
                }}
                max={maxPartySize}
              />
            )}
            {showKids && (
              <QuantityField
                label="How many are kids?"
                value={Number(kids)}
                onChange={(value) => setKids(String(value))}
                min={0}
                max={showPartySize ? Number(partySize) : 1}
              />
            )}
          </div>
        )}

        {household && attending && (
          <HouseholdPicker
            members={members}
            going={going}
            onChange={(next) => {
              setError("");
              setGoing(next);
            }}
            extraLimit={extraLimit}
            extras={extras}
            onExtras={setExtras}
            askKids={askKids}
            extraKids={extraKids}
            onExtraKids={setExtraKids}
          />
        )}

        {attending && questions.length > 0 && (
          <QuestionFields
            questions={questions}
            answers={replies}
            onChange={(id, value) => {
              setError("");
              setReplies((current) => ({ ...current, [id]: value }));
            }}
            partySize={household ? goingPeople.length + extras : showPartySize ? Number(partySize) : 1}
            named={named}
          />
        )}

        {showSignup && signup && (
          <fieldset className="flex flex-col gap-3 rounded-xl bg-sunshine-50 dark:bg-sunshine-400/10 p-4">
            <legend className="sr-only">{signup.title}</legend>
            <div>
              <p className="font-medium text-primary">{mealTrain ? "Pick a day" : "I'll bring…"}</p>
              <p className="text-sm text-tertiary">
                {mealTrain
                  ? "You'll see the drop-off address once you send."
                  : "Optional."}
              </p>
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
                            placeholder={mealTrain ? "What you're making (optional)" : "What you're bringing (optional)"}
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
          <TextArea
            label="Shipping address"
            value={address}
            onChange={setAddress}
            rows={3}
            maxLength={300}
            isRequired
            placeholder={"Your name\n123 Main St\nSan Francisco, CA 94102"}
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
                  label="Your wishlist (optional)"
                  value={wishlistUrl}
                  onChange={setWishlistUrl}
                  placeholder="regibee.com/r/your-wishlist or any store's list"
                  hint="Only the person who draws you sees it."
                />
                <TextArea
                  label="Gift ideas (optional)"
                  value={giftIdeas}
                  onChange={setGiftIdeas}
                  rows={2}
                  maxLength={1000}
                  placeholder="Cozy socks (size M), anything with cats, a good mystery novel"
                />
                {exchange.mailed && (
                  <TextArea
                    label="Shipping address"
                    value={address}
                    onChange={setAddress}
                    rows={3}
                    maxLength={300}
                    isRequired
                    placeholder={"Your name\n123 Main St\nSan Francisco, CA 94102"}
                    hint="Only the person who draws you sees it."
                  />
                )}
              </>
            )}
          </fieldset>
        )}

        {publicMessage && !asking && (
          <TextArea
            label="Share a public message (optional)"
            value={message}
            onChange={setMessage}
            rows={2}
            maxLength={MAX_COMMENT_LENGTH}
            placeholder={answer === "no" ? "Sorry to miss it! Have a great time." : mealTrain ? "Happy to help!" : "Congrats! Can't wait."}
            hint="Guests and hosts see it in the comments."
          />
        )}
        {noteOpen || !(publicMessage && !asking) ? (
          <TextArea
            label="Private note to the host (optional)"
            value={note}
            onChange={setNote}
            rows={2}
            maxLength={1000}
            placeholder={publicMessage && !asking ? "Only the hosts see this." : answer === "no" ? "Sorry to miss it!" : "Can't wait!"}
          />
        ) : (
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="self-start cursor-pointer text-sm font-medium text-tertiary hover:text-secondary hover:underline max-sm:min-h-11"
          >
            Add a private note to the host
          </button>
        )}

        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={sending} className={ACCENT_BUTTON}>
            <span className="inline-flex items-center gap-1.5">
              {sending && <Loader2 className="size-4 animate-spin" />}
              {sending ? "Sending…" : asking ? "Ask to join" : noParty ? "Send" : "Send RSVP"}
            </span>
          </Button>
          {responded && (
            <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={sending}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}

/**
 * The guest's answers to the host's questions, after they RSVP. Every question
 * that applies to their party shows, so they see what they skipped and what
 * the host added later. With their link and RSVPs still open, they can fill
 * in or change their answers here without redoing the whole RSVP.
 */
function YourAnswers({
  questions,
  answers,
  partySize,
  named,
  token,
  slug,
  saveAction,
  onSaved,
}: {
  questions: RsvpQuestion[];
  answers: RsvpAnswers;
  partySize: number;
  /** A family's people going, by name, so each meal says who it's for. */
  named: string[];
  /** The guest's token, or null when they can't change their answers. */
  token: string | null;
  slug: string;
  saveAction: (input: RsvpAnswersInput) => Promise<{ error: string | null }>;
  onSaved: (answers: RsvpAnswers) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [replies, setReplies] = useState<RsvpAnswers>(answers);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const rows = answerRows(questions, answers, partySize, "You", named);
  // Read-only, an unanswered question has nothing to show.
  const shown = token ? rows : rows.filter((row) => row.value);
  const required = missingAnswers(questions, answers, partySize, named).filter((q) => q.required).length;

  if (editing) {
    const save = async (event: React.FormEvent) => {
      event.preventDefault();
      // The same check the server makes, so a missing answer shows at once.
      const checked = readAnswers(questions, replies, partySize, named);
      if ("error" in checked) {
        setError(checked.error);
        return;
      }
      setSending(true);
      setError("");
      const result = await saveAction({ slug, token: token ?? "", answers: checked.answers });
      setSending(false);
      if (result.error) {
        setError(result.error);
        return;
      }
      onSaved(checked.answers);
      setEditing(false);
    };
    return (
      <form onSubmit={save} aria-label="Your answers" className="mt-4 flex flex-col gap-4">
        <QuestionFields
          questions={questions}
          answers={replies}
          onChange={(id, value) => {
            setError("");
            setReplies((current) => ({ ...current, [id]: value }));
          }}
          partySize={partySize}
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
              setEditing(false);
              setError("");
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  if (shown.length === 0) return null;
  const open = () => {
    setReplies(answers);
    setEditing(true);
  };
  return (
    <div className="mt-3 flex flex-col items-start gap-3">
      <dl className="flex flex-col gap-1 text-sm">
        {shown.map((row) => (
          <div key={row.id}>
            <dt className="inline font-medium text-primary">{answerLabel(row.label)} </dt>
            <dd className={cx("inline", row.value ? "text-secondary" : "text-tertiary")}>
              {row.value ?? "Not answered"}
            </dd>
          </div>
        ))}
      </dl>
      {token &&
        (required > 0 ? (
          <Button size="sm" onClick={open}>
            {`Answer ${required} ${required === 1 ? "question" : "questions"}`}
          </Button>
        ) : (
          <Button size="sm" variant="link" onClick={open}>
            Edit answers
          </Button>
        ))}
    </div>
  );
}

/** A question's name above its answers, with a star when it's required. */
function QuestionLegend({ question }: { question: RsvpQuestion }) {
  return (
    <legend className="mb-1.5 text-sm font-medium text-secondary">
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

/**
 * The host's RSVP questions (src/lib/rsvp-questions.ts). A question for each
 * person asks once for each person coming, naming them; a plus-ones question
 * asks for the name of each person but the guest.
 */
function QuestionFields({
  questions,
  answers,
  onChange,
  partySize,
  named = [],
}: {
  questions: RsvpQuestion[];
  answers: RsvpAnswers;
  onChange: (id: string, value: string | string[] | string[][]) => void;
  partySize: number;
  /** A family's people going, by name: their answers come first, and plus-ones are only the others. */
  named?: string[];
}) {
  const plusOnes = questions.find(isNamesQuestion);
  const names = plusOnes && Array.isArray(answers[plusOnes.id]) ? (answers[plusOnes.id] as string[]) : [];
  const people = Math.max(partySize, 1);
  const setPerson = (question: RsvpQuestion, length: number, index: number, value: string | string[]) => {
    const next = Array.from({ length }, (_, i) => personAnswer(answers, question.id, i));
    next[index] = value;
    onChange(question.id, next as string[] | string[][]);
  };
  const forWhom = (i: number) =>
    named.length > 0 ? personName(i, names, named) : i === 0 ? "you" : names[i - 1]?.trim() || `guest ${i + 1}`;

  /** One answer field: a short answer or the choices. */
  const field = (question: RsvpQuestion, value: string | string[], set: (value: string | string[]) => void, label: string) =>
    isChoice(question) ? (
      <ChoiceChips question={question} label={label} value={value} onChange={set} />
    ) : question.kind === "diet" ? (
      <TextArea aria-label={label} value={typeof value === "string" ? value : ""} onChange={set} rows={2} maxLength={MAX_ANSWER_LENGTH} placeholder="Vegetarian, no nuts" />
    ) : (
      <Input aria-label={label} value={typeof value === "string" ? value : ""} onChange={set} maxLength={MAX_ANSWER_LENGTH} />
    );

  // Names first, so each answer for a person can say who it's for.
  const ordered = [...questions].sort((a, b) => Number(isNamesQuestion(b)) - Number(isNamesQuestion(a)));

  return (
    <div className="flex flex-col gap-4">
      {ordered.map((question) => {
        if (isNamesQuestion(question)) {
          const count = plusOneCount(partySize, named.length);
          if (count === 0) return null;
          // In a family, the names asked for are the others they bring.
          const first = Math.max(named.length, 1) + 1;
          return (
            <fieldset key={question.id} className="flex flex-col gap-2">
              <QuestionLegend question={question} />
              {Array.from({ length: count }, (_, i) => personAnswer(answers, question.id, i)).map((name, i) => (
                <Input
                  key={i}
                  aria-label={`Name of guest ${i + first}`}
                  placeholder={`Guest ${i + first}'s name`}
                  value={typeof name === "string" ? name : ""}
                  onChange={(value) => setPerson(question, count, i, value)}
                  maxLength={MAX_NAME_LENGTH}
                />
              ))}
            </fieldset>
          );
        }
        if (question.per === "person" && people > 1) {
          return (
            <fieldset key={question.id} className="flex flex-col gap-3">
              <QuestionLegend question={question} />
              {Array.from({ length: people }, (_, i) => (
                <div key={i} className="flex flex-col gap-1.5">
                  <p aria-hidden="true" className="text-sm text-tertiary">
                    For {forWhom(i)}
                  </p>
                  {field(
                    question,
                    personAnswer(answers, question.id, i),
                    (value) => setPerson(question, people, i, value),
                    `${question.label}, for ${forWhom(i)}`,
                  )}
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
            {field(question, value, (next) => (alone ? setPerson(question, 1, 0, next) : onChange(question.id, next)), question.label)}
          </fieldset>
        );
      })}
    </div>
  );
}
