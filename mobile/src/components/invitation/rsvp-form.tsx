// The RSVP box on an invitation: the website's RsvpForm
// (src/components/rsvp-form.tsx), with the same answers, checks and words.
// It sends the website's own server action, events.submitRsvp, which saves
// the answer, takes sign-up spots and sends the guest's and host's emails.
// After the RSVP, events.saveRsvpAnswers changes only the answers to the
// host's questions.

import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from "react-native";

import { formatEventDate } from "@shared/events";
import { MAX_COMMENT_LENGTH } from "@shared/event-guest-list";
import type { InvitationPageData } from "@shared/invitation-page-types";
import { addressFieldHint } from "@shared/exchange-addresses";
import {
  MAX_PARTY_NAME_LENGTH,
  initialParty,
  partyKids,
  partyLine,
  partyNames,
  partyPersonLabel,
  type PartyPerson,
} from "@shared/rsvp-party";
import {
  MAX_ANSWER_LENGTH,
  MAX_NAME_LENGTH,
  MAX_OPTION_LENGTH,
  answerLabel,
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
} from "@shared/rsvp-questions";
// The old way a family answers, which the invitation's loader still sends
// (src/lib/household-legacy.ts). The server saves it for each person.
import {
  comingLine,
  extraSpots,
  goingMembers,
  initialGoing,
  isHousehold,
  legacyGreetingName as greetingName,
  partyEmailProblem,
  type HouseholdMember,
} from "@shared/household-legacy";
import { describeClaim, formatSlotDate, MAX_CLAIM_NOTE_LENGTH, rowIsOpen, spotsLabel, type GuestSignupRow } from "@shared/signups";

import { Icon, type IconName } from "@/components/icon";
import { useAccentButton } from "@/components/invitation/accent";
import { AccountPrompt } from "@/components/account-prompt";
import { Button, Chip, Field, haptic, IconButton, SwitchRow, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

import { useSectionColors } from "./colors";
import { WishlistStep } from "./wishlist-step";
import { GuestIdentity } from "./guest-identity";
import { useSectionBox } from "./section-surface";

type Answer = "yes" | "maybe" | "no";

const PARTY_ANSWERS: { value: Answer; label: string; icon: IconName }[] = [
  { value: "yes", label: "Going", icon: "check" },
  { value: "maybe", label: "Maybe", icon: "info" },
  { value: "no", label: "Can't go", icon: "close" },
];

// A gift exchange with no get-together asks only whether you're in.
const EXCHANGE_ANSWERS: { value: Answer; label: string; icon: IconName }[] = [
  { value: "yes", label: "I'm in", icon: "check" },
  { value: "no", label: "Not this year", icon: "close" },
];

// A meal train has no get-together either: guests say whether they can help.
const MEAL_TRAIN_ANSWERS: { value: Answer; label: string; icon: IconName }[] = [
  { value: "yes", label: "I can help", icon: "check" },
  { value: "no", label: "Not this time", icon: "close" },
];

type Shown = Answer | "waitlist" | "requested" | "declined";

/** A person coming, as a card on the RSVP form, with a key that stays with them. */
type PartyCard = PartyPerson & { key: string };

const SUMMARY: Record<Shown, string> = {
  yes: "You're going",
  maybe: "You're maybe attending",
  no: "You can't make it",
  waitlist: "You're on the waitlist",
  requested: "Your request is with the host",
  declined: "The host couldn't add you this time",
};

/** A reply-by date for the pill beside the heading: "Dec 20". Noon, so no time zone moves the day. */
function shortDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function rowName(row: Pick<GuestSignupRow, "label" | "slotDate">) {
  return row.slotDate ? `${formatSlotDate(row.slotDate)}: ${row.label}` : row.label;
}

/** The answer just sent, shown until the reloaded invitation brings it back. */
interface Saved {
  status: Shown;
  partySize: number;
  kidsCount: number;
  note: string | null;
  inExchange: boolean;
  picks: Map<string, string>;
  answers: RsvpAnswers;
  /** A family's people going, by id. */
  going: string[];
  /** The people brought, by name, or null for an RSVP from before names were saved. */
  party: PartyPerson[] | null;
  /** Only the answers to the questions changed, so there's no thanks line. */
  answersOnly?: boolean;
}

/**
 * A bordered box with the RSVP's heading. `action` sits beside the heading,
 * such as the pencil that changes an answer, and `badge` is a small pill there,
 * such as "Reply by Dec 20". With `highlight`, the border glows on and off in
 * the invitation's accent until the guest replies: the website's light that
 * circles the card, which React Native's borders can't draw.
 */
function RsvpBox({
  heading,
  action,
  badge,
  highlight = false,
  children,
}: {
  heading: string;
  action?: React.ReactNode;
  badge?: string | null;
  highlight?: boolean;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  const box = useSectionBox();
  const accent = useAccentButton();
  return (
    <View style={[styles.box, { borderColor: theme.border, backgroundColor: theme.surface }, box]}>
      {highlight ? <GlowingEdge color={accent?.bg ?? theme.tint} /> : null}
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1 }}>
          {heading}
        </Text>
        {badge ? (
          <View style={{ marginTop: 2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: theme.tintSoft }}>
            <Text variant="caption" tone="tint" style={{ fontWeight: "600" }}>
              {badge}
            </Text>
          </View>
        ) : null}
        {action}
      </View>
      {children}
    </View>
  );
}

/** The RSVP box's border in `color`, fading in and out. Still for people who ask for less motion. */
function GlowingEdge({ color }: { color: string }) {
  const [glow] = useState(() => new Animated.Value(0));
  const [still, setStill] = useState(false);
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      setStill(reduce);
      if (reduce) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(glow, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(glow, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.delay(1400),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [glow]);
  if (still) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { margin: -1, borderRadius: radius.lg, borderWidth: 1.5, borderColor: color, opacity: glow }]}
    />
  );
}

/**
 * In place of the RSVP form, for a guest on their own link who has only a
 * save the date so far (waitingForInvitation in src/lib/event-sends.ts). The
 * website's SaveTheDateNotice, in its words.
 */
export function SaveTheDateCard() {
  return (
    <RsvpBox heading="Save the date">
      <Text variant="callout" tone="tertiary">
        The invitation, with the RSVP, is on its way.
      </Text>
    </RsvpBox>
  );
}

/**
 * `onNewToken` gets the guest's own token after someone on the plain event
 * link RSVPs, so the screen can switch to their own link.
 */
export function RsvpForm({
  page,
  onNewToken,
  onNotYou,
}: {
  page: InvitationPageData;
  onNewToken: (token: string) => void;
  /** "Not you?" on a guest's own link: opens the event's plain link. */
  onNotYou: () => void;
}) {
  const theme = useTheme();
  const box = useSectionBox();
  const mint = useSectionColors("mintSoft");
  const sunshine = useSectionColors("sunshineSoft");
  const { run } = useRunEventAction();
  const { rsvp } = page;
  const { guest, exchange, signup, mealTrain, questions, maxPartySize, askKids, passed } = rsvp;
  // Older servers don't send these.
  const closed = rsvp.closed === "passed" ? null : (rsvp.closed ?? null);
  const spotsLeft = rsvp.spotsLeft ?? null;
  // RSVPs closed for good: the day passed, the host closed them, or the event is cancelled.
  const locked = passed || Boolean(closed);
  const token = page.guestToken;
  // Everyone gives everyone: everyone who's coming takes part, with a wishlist.
  const everyone = exchange?.kind === "everyone";
  // Mailed gifts: there's no get-together, so the exchange is the whole event.
  const exchangeOnly = Boolean(exchange?.mailed);
  // No party to come to: no party size, and answers that fit.
  const noParty = exchangeOnly || mealTrain;
  const rows = signup?.rows ?? [];
  const minePicks = () => new Map(rows.filter((r) => r.mine).map((r) => [r.id, r.mine?.note ?? ""]));
  const [picks, setPicks] = useState<Map<string, string>>(minePicks);
  const [saved, setSaved] = useState<Saved | null>(null);
  // A family's invitation: the guest picks which of its people are coming
  // (src/lib/households.ts). Older servers don't send members.
  const members: HouseholdMember[] = !noParty && guest?.members && isHousehold(guest.members) ? guest.members : [];
  const household = members.length > 0;
  const current: Saved | null =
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
          party: guest.party ?? null,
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
  const asking = Boolean(rsvp.askToJoin) && !guest;
  // A family: who's going. Anyone else coming, a family or not, is one card
  // each, with a name and whether they're a kid (@shared/rsvp-party).
  const [going, setGoing] = useState<string[]>(() => initialGoing(members));
  // How many people the guest can bring besides themselves or the family's
  // people. A host may have lowered it since they answered.
  const room = household ? extraSpots(maxPartySize, members.length) : Math.max(maxPartySize - 1, 0);
  const [party, setParty] = useState<PartyCard[]>(() =>
    !guest || guest.status === "pending" || guest.status === "no"
      ? []
      : initialParty({
          party: guest.party,
          partySize: guest.partySize,
          kidsCount: guest.kidsCount ?? 0,
          base: household ? goingMembers(members).length : 1,
          plusOneNames: legacyPlusOnes(questions, guest.answers ?? {}),
        })
          .slice(0, room)
          .map((person, i) => ({ ...person, key: `p${i}` })),
  );
  const nextKey = useRef(party.length);
  const goingPeople = members.filter((m) => going.includes(m.id));
  const named = goingPeople.map((m) => m.name);
  // The guest can post a public message to the comments with the RSVP.
  const canPostPublic = Boolean(rsvp.publicMessage) && !asking;
  // One message box. It goes to the comments, or with "Only the hosts can see
  // this", to the hosts as a private note. A note already sent starts it private.
  const [message, setMessage] = useState(guest?.note ?? "");
  const [privateMessage, setPrivateMessage] = useState(Boolean(guest?.note) || !canPostPublic);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // New guests join the exchange unless they say otherwise.
  const [join, setJoin] = useState(guest?.status === "pending" || !guest ? true : Boolean(guest.inExchange));
  const [wishlistUrl, setWishlistUrl] = useState(guest?.wishlistUrl ?? "");
  const [giftIdeas, setGiftIdeas] = useState(guest?.giftIdeas ?? "");
  const [address, setAddress] = useState(guest?.shippingAddress ?? "");
  const [replies, setReplies] = useState<RsvpAnswers>(guest?.answers ?? {});
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const accentButton = useAccentButton();
  const allAnswers = exchangeOnly ? EXCHANGE_ANSWERS : mealTrain ? MEAL_TRAIN_ANSWERS : PARTY_ANSWERS;
  const answers = asking ? allAnswers.filter((a) => a.value !== "no") : allAnswers;
  const question = exchangeOnly ? "are you in?" : mealTrain ? "can you help?" : "can you make it?";
  const heading = asking ? "Ask to join" : guest ? `Hi ${greetingName(guest.name, members)}, ${question}` : question[0].toUpperCase() + question.slice(1);

  // A cancelled event's invitation says so at the top. There's nothing to answer.
  if (closed === "cancelled") return null;

  if (!guest && !rsvp.openRsvp) {
    return (
      <RsvpBox heading="RSVP">
        <Text variant="callout" tone="tertiary">
          To RSVP, open the link in your invitation email.
        </Text>
      </RsvpBox>
    );
  }

  // Someone who asked to join sees their request, and nothing only guests see.
  if (current && (current.status === "requested" || current.status === "declined")) {
    const size = current.partySize;
    return (
      <RsvpBox heading={SUMMARY[current.status]}>
        <Text variant="callout" tone="tertiary">
          {current.status === "requested"
            ? `You asked to come${!noParty && size > 1 ? ` with ${size} people` : ""}. We'll email you when the host answers.`
            : "Get in touch with the host if you think this was a mistake."}
        </Text>
      </RsvpBox>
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
    const answered = (
      <RsvpBox
        // Changing an answer is rare, so it's a small pencil beside the heading, not a button in the card.
        action={
          !locked ? (
            <IconButton icon="edit" size={18} color={theme.textSecondary} accessibilityLabel={changeLabel} onPress={() => setEditing(true)} />
          ) : null
        }
        heading={
          exchangeOnly
            ? current.status === "yes"
              ? "You're in the gift exchange"
              : "You're sitting this one out"
            : mealTrain
              ? current.status === "yes"
                ? "You're signed up to help"
                : "You're sitting this one out"
              : `${SUMMARY[current.status]}${current.status !== "no" && size > 1 ? ` (${size} people${kidsText})` : ""}`
        }
      >
        {household && current.status !== "no" && comingLine(members, current.going, current.partySize) ? (
          <Text variant="callout" tone="secondary">
            {comingLine(members, current.going, current.partySize)}
          </Text>
        ) : null}
        {!household && current.status !== "no" && current.party && partyLine(current.party) ? (
          <Text variant="callout" tone="secondary">
            {partyLine(current.party)}
          </Text>
        ) : null}
        {/* The thanks shows only right after saving. On a later visit the heading says it all. */}
        {current.status === "waitlist" ? (
          <Text variant="callout" tone="tertiary">
            The event is full. If a spot opens up, you're in.
          </Text>
        ) : saved && !saved.answersOnly ? (
          <Text variant="callout" tone="tertiary">
            {current.status === "no" ? "Thanks for letting the host know." : "Thanks! The host has your answer."}
          </Text>
        ) : null}
        {closed === "deadline" ? (
          <Text variant="footnote" tone="tertiary">
            RSVPs are closed. To change your answer, get in touch with the host.
          </Text>
        ) : null}
        {exchange && !everyone && !exchangeOnly && current.status !== "no" ? (
          <Text variant="footnote" tone="secondary">
            {current.inExchange ? "You're in the gift exchange." : "You're not in the gift exchange."}
          </Text>
        ) : null}
        {exchange && !everyone && current.inExchange && !exchange.drawn ? (
          <Text variant="footnote" tone="tertiary">
            We&apos;ll email you who you&apos;re giving to when names are drawn.
          </Text>
        ) : null}
        {current.status !== "no" && questions.length > 0 ? (
          <YourAnswers
            questions={questions}
            answers={current.answers}
            partySize={Math.max(current.partySize, 1)}
            named={members.filter((m) => current.going.includes(m.id)).map((m) => m.name)}
            party={current.party}
            // A guest changes their answers on their own link. Once RSVPs
            // close, they only see them.
            token={locked ? null : token}
            slug={page.slug}
            onSaved={(next) => {
              setReplies(next);
              setSaved({ ...current, answers: next, answersOnly: true });
            }}
          />
        ) : null}
        {signedUp.length > 0 ? (
          <View style={{ gap: 2 }}>
            <Text variant="footnote" style={{ fontWeight: "600" }}>
              You signed up for
            </Text>
            {signedUp.map((line) => (
              <Text key={line} variant="footnote" tone="secondary">
                • {line}
              </Text>
            ))}
          </View>
        ) : null}
        {current.note ? (
          <Text variant="footnote" tone="secondary">
            Your private note: {current.note}
          </Text>
        ) : null}
        {/* The wishlist comes after the RSVP, as its own quieter part. */}
        {everyone && current.status !== "no" && rsvp.wishlist && token ? <WishlistStep page={page} wishlist={rsvp.wishlist} token={token} /> : null}
      </RsvpBox>
    );
    // Signed out, the guest is offered a free account (AccountPrompt shows
    // only then). An account finds the event by the guest's email, so a guest
    // the host added without one isn't offered it.
    const guestEmail = guest ? (guest.email ?? null) : email.trim() || null;
    if (!guestEmail) return answered;
    // Signing up comes back to the guest's own link, where their answer shows.
    return (
      <>
        {answered}
        <AccountPrompt
          context="rsvp"
          returnTo={token ? `/e/${page.slug}?g=${encodeURIComponent(token)}` : `/e/${page.slug}`}
          email={guestEmail}
          style={box}
        />
      </>
    );
  }

  if (passed) {
    return (
      <RsvpBox heading="This event has passed">
        <Text variant="callout" tone="tertiary">
          RSVPs are closed.
        </Text>
      </RsvpBox>
    );
  }

  if (closed === "deadline") {
    return (
      <RsvpBox heading="RSVPs are closed">
        <Text variant="callout" tone="tertiary">
          {page.event.rsvp_by ? `The host asked for replies by ${formatEventDate(page.event.rsvp_by)}. ` : ""}Get in touch with the host.
        </Text>
      </RsvpBox>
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
  // Everyone coming, in order: the guest or the family's people going, then the people they bring.
  const base = household ? goingPeople.length : 1;
  const size = noParty ? 1 : base + party.length;
  const perPerson = questions.filter((q) => q.per === "person" && !isNamesQuestion(q));
  const onceQuestions = questions.filter((q) => q.per === "party" && !isNamesQuestion(q));
  // The cards show when there's someone to pick, someone to add, or something to ask each person.
  const showPeople = !noParty && attending && (household || room > 0 || perPerson.length > 0);
  const partyLabels = party.map((p, i) => partyPersonLabel(p, i, base));
  // The people brought can have their own email, for copies of the guest's
  // emails (@shared/rsvp-party). Those copies follow the guest's own address,
  // so a guest without one isn't asked, and nor is someone asking to join.
  const askEmails = !asking && (!guest || Boolean(guest.hasEmail));
  // Who each answer is for: "you" or the family's people, then the others.
  const who = (i: number) => (i < base ? (household ? (named[i] ?? `guest ${i + 1}`) : "you") : partyLabels[i - base]);
  // Each person's key, in order, so their answers move with them when someone is added or taken off.
  const keysFor = (goingIds: string[], cards: PartyCard[]) => [...(household ? goingIds : ["you"]), ...cards.map((c) => c.key)];
  const changePeople = (goingIds: string[], cards: PartyCard[]) => {
    setError("");
    setReplies((now) => movePersonAnswers(questions, now, keysFor(going, party), keysFor(goingIds, cards)));
    setGoing(goingIds);
    setParty(cards);
  };
  const setAnswerFor = (q: RsvpQuestion, index: number, value: string | string[]) => {
    setError("");
    setReplies((now) => {
      const next = Array.from({ length: size }, (_, i) => personAnswer(now, q.id, i));
      next[index] = value;
      return { ...now, [q.id]: next as string[] | string[][] };
    });
  };
  /** The questions asked of the person at `index`, inside their card. */
  const personQuestions = (index: number) =>
    perPerson.length > 0 ? (
      <View style={{ gap: spacing.md }}>
        {perPerson.map((q) => (
          <View key={q.id} style={{ gap: 6 }}>
            <QuestionLabel question={q} small />
            <AnswerField
              question={q}
              value={personAnswer(replies, q.id, index)}
              onChange={(value) => setAnswerFor(q, index, value)}
              label={`${q.label}, for ${who(index)}`}
            />
          </View>
        ))}
      </View>
    ) : null;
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
  async function send() {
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
    const sentParty: PartyPerson[] =
      attending && !noParty
        ? party.map(({ key: _key, email: personEmail, ...person }) => ({
            ...person,
            // Always sent, "" for none, so the server knows to remove one.
            email: askEmails ? (personEmail ?? "").trim().toLowerCase() : "",
          }))
        : [];
    const emailProblem = askEmails ? partyEmailProblem(sentParty, guest ? null : email, base) : null;
    if (emailProblem) {
      setError(emailProblem);
      return;
    }
    const partySize = noParty ? 1 : base + sentParty.length;
    // A family's own kids always count. The people added are kids only when the event asks.
    const kidsCount = attending && !noParty ? goingPeople.filter((m) => m.kid).length + (askKids ? partyKids(sentParty) : 0) : 0;
    // The same check the server makes, so a missing answer shows at once. An
    // event that still asks for plus-ones' names gets them from the cards.
    const namesQuestion = questions.find(isNamesQuestion);
    const given = namesQuestion ? { ...replies, [namesQuestion.id]: partyNames(sentParty) } : replies;
    const checked = attending && questions.length > 0 ? readAnswers(questions, given, partySize, named) : { answers: {} };
    if ("error" in checked) {
      setError(checked.error);
      return;
    }
    setSending(true);
    setError("");
    try {
      const result = await run<{ token?: string; waitlisted?: boolean; requested?: boolean }>("events.submitRsvp", {
        slug: page.slug,
        token,
        name: guest ? undefined : name,
        email: guest ? undefined : email,
        status: answer,
        partySize,
        kidsCount,
        ...(household ? { going: answer === "no" ? [] : going } : {}),
        ...(!noParty ? { people: sentParty } : {}),
        note: privateMessage ? message : "",
        ...(canPostPublic && !privateMessage && message.trim() ? { publicMessage: message } : {}),
        // When everyone gives everyone, the wishlist comes after, in its own step.
        exchange: exchange && !asking
          ? everyone
            ? { join: inExchange, ...(exchange.mailed && inExchange ? { shippingAddress: address } : {}) }
            : { join: inExchange, wishlistUrl, giftIdeas, shippingAddress: address }
          : undefined,
        signups: signup && !asking ? (answer === "no" ? [] : [...picks].map(([itemId, itemNote]) => ({ itemId, note: itemNote }))) : undefined,
        answers: checked.answers,
      });
      haptic("success");
      setSaved({
        status: result?.requested ? "requested" : result?.waitlisted ? "waitlist" : answer,
        partySize: answer === "no" ? 0 : partySize,
        kidsCount: answer === "no" ? 0 : kidsCount,
        going: answer === "no" ? [] : going,
        party: answer === "no" ? [] : sentParty,
        note: privateMessage ? message.trim() || null : null,
        inExchange,
        picks: answer === "no" ? new Map() : new Map(picks),
        answers: checked.answers,
      });
      if (answer === "no") setPicks(new Map());
      // A public message is in the comments now. Another RSVP starts a new one.
      if (!privateMessage) setMessage("");
      setEditing(false);
      // Someone on the plain link now has their own: switch to it, so the
      // screen shows their answer and they can change it later.
      if (!token && result?.token) onNewToken(result.token);
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  const togglePick = (id: string) => {
    setError("");
    haptic();
    setPicks((now) => {
      const next = new Map(now);
      if (next.has(id)) next.delete(id);
      else next.set(id, "");
      return next;
    });
  };

  return (
    <RsvpBox heading={heading} highlight={!responded} badge={page.event.rsvp_by && !responded ? `Reply by ${shortDate(page.event.rsvp_by)}` : null}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Your answer" style={{ flexDirection: "row", gap: spacing.sm }}>
        {answers.map(({ value, label, icon }) => {
          const selected = answer === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                haptic();
                setAnswer(value);
                setError("");
              }}
              style={({ pressed }) => [
                styles.answer,
                {
                  backgroundColor: selected ? theme.tint : theme.surface,
                  borderColor: selected ? theme.tint : theme.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Icon name={icon} size={16} color={selected ? theme.onTint : theme.text} weight="semibold" />
              <Text variant="subhead" style={{ fontWeight: "600", color: selected ? theme.onTint : theme.text }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {spotsText ? (
        <Text variant="footnote" tone="tertiary">
          {spotsText}
        </Text>
      ) : null}

      {/* On their own link, the guest's name and email show locked. */}
      {guest ? <GuestIdentity slug={page.slug} token={token} guest={guest} onNotYou={onNotYou} /> : null}
      {!guest ? (
        <>
          <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={100} />
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoComplete="email"
            textContentType="emailAddress"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            hint={asking ? "We'll email you when the host answers." : "We'll email you a link to change your answer."}
          />
        </>
      ) : null}

      {showPeople ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.sm }}>
            <Text variant="callout" accessibilityRole="header" style={{ fontWeight: "600" }}>
              Who&apos;s coming?
            </Text>
            {room > 0 ? (
              <Text variant="footnote" tone="tertiary">
                Up to {(household ? members.length : 1) + room}
              </Text>
            ) : null}
          </View>

          {household ? (
            members.map((member) => {
              const on = going.includes(member.id);
              const index = goingPeople.findIndex((m) => m.id === member.id);
              return (
                <View key={member.id} style={[styles.person, { borderColor: on ? theme.tint : theme.border, backgroundColor: theme.surface }]}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={member.kid ? `${member.name}, kid` : member.name}
                    onPress={() => {
                      haptic();
                      const next = new Set(going);
                      if (on) next.delete(member.id);
                      else next.add(member.id);
                      changePeople(members.filter((m) => next.has(m.id)).map((m) => m.id), party);
                    }}
                    style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", minHeight: 44 }}
                  >
                    <Icon name={on ? "checkbox" : "checkboxEmpty"} size={22} color={on ? theme.tint : theme.textTertiary} />
                    <Text variant="callout" style={{ flex: 1, fontWeight: "600" }}>
                      {member.name}
                    </Text>
                    {member.kid ? (
                      <Text variant="footnote" tone="tertiary">
                        Kid
                      </Text>
                    ) : null}
                  </Pressable>
                  {on ? personQuestions(index) : null}
                </View>
              );
            })
          ) : (
            <View style={[styles.person, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <Text variant="callout" style={{ fontWeight: "600" }}>
                {guest?.name ?? (name.trim() || "You")}
              </Text>
              {personQuestions(0)}
            </View>
          )}

          {party.map((person, i) => (
            <View key={person.key} style={[styles.person, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                <View style={{ flex: 1 }}>
                  <Field
                    accessibilityLabel={`Name of guest ${base + i + 1}`}
                    placeholder={`Guest ${base + i + 1}'s name`}
                    value={person.name}
                    onChangeText={(value) => setParty(party.map((p) => (p.key === person.key ? { ...p, name: value } : p)))}
                    maxLength={MAX_PARTY_NAME_LENGTH}
                    autoCapitalize="words"
                  />
                </View>
                {askKids ? (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: Boolean(person.kid) }}
                    accessibilityLabel={`${partyLabels[i]} is a kid`}
                    onPress={() => {
                      haptic();
                      setParty(party.map((p) => (p.key === person.key ? { ...p, kid: !p.kid } : p)));
                    }}
                    style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 4 }}
                  >
                    <Icon name={person.kid ? "checkbox" : "checkboxEmpty"} size={22} color={person.kid ? theme.tint : theme.textTertiary} />
                    <Text variant="callout">Kid</Text>
                  </Pressable>
                ) : null}
                <IconButton
                  icon="close"
                  size={18}
                  color={theme.textTertiary}
                  accessibilityLabel={`Remove ${partyLabels[i]}`}
                  onPress={() => changePeople(going, party.filter((p) => p.key !== person.key))}
                />
              </View>
              {askEmails ? (
                <Field
                  accessibilityLabel={`Email for ${partyLabels[i]}`}
                  placeholder={`${person.name.trim() ? `${person.name.trim()}'s` : "Their"} email`}
                  value={person.email ?? ""}
                  onChangeText={(value) => {
                    setError("");
                    setParty(party.map((p) => (p.key === person.key ? { ...p, email: value } : p)));
                  }}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={254}
                />
              ) : null}
              {personQuestions(base + i)}
            </View>
          ))}

          {party.length < room ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                haptic();
                setError("");
                setParty([...party, { name: "", key: `p${nextKey.current++}` }]);
              }}
              style={({ pressed }) => [styles.addPerson, { borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}
            >
              <Icon name="add" size={16} color={theme.tint} />
              <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
                Add a person
              </Text>
            </Pressable>
          ) : null}
          {askEmails && party.length > 0 ? (
            <Text variant="footnote" tone="tertiary">
              Anyone with an email gets the same updates you do.
            </Text>
          ) : null}
        </View>
      ) : null}

      {attending && onceQuestions.length > 0 ? (
        <QuestionFields
          questions={onceQuestions}
          answers={replies}
          onChange={(id, value) => {
            setError("");
            setReplies((now) => ({ ...now, [id]: value }));
          }}
          people={[]}
        />
      ) : null}

      {showSignup && signup ? (
        <View style={[styles.tinted, { backgroundColor: sunshine.fill }]}>
          <View style={{ gap: 2 }}>
            <Text variant="callout" style={{ fontWeight: "600" }}>
              {mealTrain ? "Pick a day" : "I'll bring…"}
            </Text>
            {mealTrain ? (
              <Text variant="footnote" tone="tertiary">
                You&apos;ll see the drop-off address once you send.
              </Text>
            ) : null}
          </View>
          {rows.length === 0 ? (
            <Text variant="footnote" tone="tertiary">
              The host hasn&apos;t added anything to sign up for yet.
            </Text>
          ) : (
            rows.map((row) => {
              const picked = picks.has(row.id);
              const open = rowIsOpen(row);
              const disabled = !picked && !open;
              const status = row.passed && !row.mine ? "Over" : row.mine ? "Yours" : spotsLabel(row);
              const hint = [status, row.bringing.length > 0 ? `Bringing: ${row.bringing.join(", ")}` : null].filter(Boolean).join(" · ");
              return (
                <View key={row.id} style={{ gap: spacing.sm }}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: picked, disabled }}
                    accessibilityLabel={rowName(row)}
                    accessibilityHint={hint}
                    disabled={disabled}
                    onPress={() => togglePick(row.id)}
                    style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", opacity: disabled ? 0.5 : 1 }}
                  >
                    <Icon name={picked ? "checkbox" : "checkboxEmpty"} size={22} color={picked ? theme.tint : theme.textTertiary} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="callout" style={{ fontWeight: "600" }}>
                        {rowName(row)}
                      </Text>
                      <Text variant="footnote" tone="tertiary">
                        {hint}
                      </Text>
                    </View>
                  </Pressable>
                  {picked ? (
                    <View style={{ paddingLeft: 30 }}>
                      <Field
                        accessibilityLabel={`What you're ${mealTrain ? "making" : "bringing"} for ${rowName(row)}`}
                        value={picks.get(row.id) ?? ""}
                        onChangeText={(value) => setPicks((now) => new Map(now).set(row.id, value))}
                        maxLength={MAX_CLAIM_NOTE_LENGTH}
                        placeholder={mealTrain ? "What you're making" : "What you're bringing"}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {everyone && attending && exchange?.mailed && !asking ? (
        <Field
          label="Shipping address"
          value={address}
          onChangeText={setAddress}
          multiline
          maxLength={300}
          autoComplete="postal-address"
          textContentType="fullStreetAddress"
          placeholder={"Your name\n123 Main St\nSan Francisco, CA 94102"}
          hint={addressFieldHint(exchange.addresses ?? "guests")}
        />
      ) : null}

      {everyone && attending && !asking && !guest?.wishlistUrl && !guest?.giftIdeas ? (
        <View style={[styles.tinted, { backgroundColor: theme.surfaceAlt }]}>
          <Text variant="footnote" tone="secondary">
            Everyone gives everyone. You&apos;ll add your wishlist after you RSVP.
          </Text>
        </View>
      ) : null}

      {exchange && !everyone && !asking && (attending || exchangeOnly) && answer !== "no" ? (
        <View style={[styles.tinted, { backgroundColor: mint.fill, paddingHorizontal: canChooseJoin ? 0 : spacing.lg }]}>
          {canChooseJoin ? (
            <SwitchRow
              label="Join the gift exchange"
              value={join}
              onValueChange={setJoin}
            />
          ) : exchange.drawn && !alreadyIn ? (
            <Text variant="footnote" tone="secondary">
              Names have been drawn. Ask the host if you&apos;d like to join.
            </Text>
          ) : (
            <Text variant="callout" style={{ fontWeight: "600" }}>
              Your gift exchange details
            </Text>
          )}
          {inExchange ? (
            <View style={{ gap: spacing.md, paddingHorizontal: canChooseJoin ? spacing.lg : 0 }}>
              <Field
                label="Your wishlist"
                value={wishlistUrl}
                onChangeText={setWishlistUrl}
                placeholder="regibee.com/r/your-wishlist or any store's list"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                hint="Only the person who draws you sees it."
              />
              <Field
                label="Gift ideas"
                value={giftIdeas}
                onChangeText={setGiftIdeas}
                multiline
                maxLength={1000}
                placeholder="Cozy socks (size M), anything with cats, a good mystery novel"
              />
              {exchange.mailed ? (
                <Field
                  label="Shipping address"
                  value={address}
                  onChangeText={setAddress}
                  multiline
                  maxLength={300}
                  autoComplete="postal-address"
                  textContentType="fullStreetAddress"
                  placeholder={"Your name\n123 Main St\nSan Francisco, CA 94102"}
                  hint="Only the person who draws you sees it."
                />
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={{ gap: spacing.xs }}>
        <Field
          label={canPostPublic ? "Message" : "Message to the host"}
          value={message}
          onChangeText={setMessage}
          multiline
          maxLength={privateMessage ? 1000 : MAX_COMMENT_LENGTH}
          placeholder={answer === "no" ? "Sorry to miss it! Have a great time." : mealTrain ? "Happy to help!" : "Congrats! Can't wait."}
        />
        {/* Without the box, a message goes to the comments for guests and hosts to see. */}
        {canPostPublic ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: privateMessage }}
            onPress={() => {
              haptic();
              setPrivateMessage(!privateMessage);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 }}
          >
            <Icon name={privateMessage ? "checkbox" : "checkboxEmpty"} size={22} color={privateMessage ? theme.tint : theme.textTertiary} />
            <Text variant="callout">Only the hosts can see this</Text>
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Button title={asking ? "Ask to join" : noParty ? "Send" : "Send RSVP"} loading={sending} onPress={send} colors={accentButton} />
        {responded ? <Button title="Cancel" variant="ghost" disabled={sending} onPress={() => setEditing(false)} /> : null}
      </View>
    </RsvpBox>
  );
}

/**
 * The guest's answers to the host's questions, after they RSVP: the website's
 * YourAnswers. Every question that applies to their party shows, so they see
 * what they skipped and what the host added later, and with their link and
 * RSVPs still open they can fill in or change their answers here.
 */
function YourAnswers({
  questions,
  answers,
  partySize,
  named,
  party,
  token,
  slug,
  onSaved,
}: {
  questions: RsvpQuestion[];
  answers: RsvpAnswers;
  partySize: number;
  /** A family's people going, by name, so each meal says who it's for. */
  named: string[];
  /** The people brought, by name (@shared/rsvp-party), or null for an RSVP from before names were saved. */
  party: PartyPerson[] | null;
  /** The guest's token, or null when they can't change their answers. */
  token: string | null;
  slug: string;
  onSaved: (answers: RsvpAnswers) => void;
}) {
  const { run } = useRunEventAction();
  const [editing, setEditing] = useState(false);
  const [replies, setReplies] = useState<RsvpAnswers>(answers);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const accentButton = useAccentButton();
  const names = party ? partyNames(party) : null;
  const rows = answerRows(questions, answers, partySize, "You", named, names);
  // Read-only, an unanswered question has nothing to show.
  const shown = token ? rows : rows.filter((row) => row.value);
  const required = missingAnswers(questions, answers, partySize, named, Boolean(party)).filter((q) => q.required).length;
  // Who each answer is for: "you" or the family's people, then the people brought.
  const plusOnes = names ?? legacyPlusOnes(questions, answers);
  const people = Array.from({ length: partySize }, (_, i) =>
    named.length > 0 ? personName(i, plusOnes, named) : i === 0 ? "you" : plusOnes[i - 1]?.trim() || `guest ${i + 1}`,
  );

  async function save() {
    // The same check the server makes, so a missing answer shows at once. A
    // saved party answers the old plus-ones' names question.
    const namesQuestion = questions.find(isNamesQuestion);
    const given = party && namesQuestion ? { ...replies, [namesQuestion.id]: partyNames(party) } : replies;
    const checked = readAnswers(questions, given, partySize, named);
    if ("error" in checked) {
      setError(checked.error);
      return;
    }
    setSending(true);
    setError("");
    try {
      await run("events.saveRsvpAnswers", { slug, token, answers: checked.answers });
      haptic("success");
      onSaved(checked.answers);
      setEditing(false);
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  if (editing) {
    return (
      <View style={{ gap: spacing.lg }}>
        <QuestionFields
          questions={party ? questions.filter((q) => !isNamesQuestion(q)) : questions}
          answers={replies}
          onChange={(id, value) => {
            setError("");
            setReplies((now) => ({ ...now, [id]: value }));
          }}
          people={people}
          named={named}
        />
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <View style={{ gap: spacing.sm }}>
          <Button title="Save answers" loading={sending} onPress={save} colors={accentButton} />
          <Button
            title="Cancel"
            variant="ghost"
            disabled={sending}
            onPress={() => {
              setEditing(false);
              setError("");
            }}
          />
        </View>
      </View>
    );
  }

  if (shown.length === 0) return null;
  const open = () => {
    haptic();
    setReplies(answers);
    setEditing(true);
  };
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: 2 }}>
        {shown.map((row) => (
          <Text key={row.id} variant="footnote" tone={row.value ? "secondary" : "tertiary"}>
            <Text variant="footnote" style={{ fontWeight: "600" }}>
              {answerLabel(row.label)}{" "}
            </Text>
            {row.value ?? "Not answered"}
          </Text>
        ))}
      </View>
      {token ? (
        <Button
          title={required > 0 ? `Answer ${required} ${required === 1 ? "question" : "questions"}` : "Edit answers"}
          size="small"
          variant={required > 0 ? "primary" : "secondary"}
          style={{ alignSelf: "flex-start" }}
          onPress={open}
        />
      ) : null}
    </View>
  );
}

/** A question's name above its answers, with a star when it's required. Like the website's QuestionLegend. */
function QuestionLabel({ question, small = false }: { question: RsvpQuestion; small?: boolean }) {
  const theme = useTheme();
  return (
    <Text variant="footnote" tone={small ? "tertiary" : "secondary"} style={small ? undefined : { fontWeight: "600" }}>
      {question.label}
      {question.required ? <Text style={{ color: theme.tint }} accessibilityLabel=" (required)">{" *"}</Text> : null}
    </Text>
  );
}

/**
 * The choices of a choose-one or choose-any question, as chips. With "Other",
 * a last chip opens a field for the guest's own answer. The website's ChoiceChips.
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

  return (
    <View style={{ gap: spacing.sm }}>
      <View
        accessibilityRole={many ? undefined : "radiogroup"}
        accessibilityLabel={label}
        style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}
      >
        {question.options.map((option) => (
          <Chip key={option} label={option} selected={chosen.includes(option)} onPress={() => toggle(option)} />
        ))}
        {question.other ? (
          <Chip
            label="Other"
            selected={otherOpen}
            onPress={() => {
              const open = !otherOpen;
              setOtherOpen(open);
              if (!many) onChange(open ? own : "");
              else if (!open) onChange(chosen);
            }}
          />
        ) : null}
      </View>
      {otherOpen ? (
        <Field
          accessibilityLabel={`${label}: your own answer`}
          placeholder="Your answer"
          value={own}
          maxLength={MAX_OPTION_LENGTH}
          autoFocus
          onChangeText={(text) => onChange(many ? [...chosen, ...(text ? [text] : [])] : text)}
        />
      ) : null}
    </View>
  );
}

/** One answer to a question: its choices as chips, or a short answer. The website's AnswerField. */
function AnswerField({
  question,
  value,
  onChange,
  label,
}: {
  question: RsvpQuestion;
  value: string | string[];
  onChange: (value: string | string[]) => void;
  label: string;
}) {
  if (isChoice(question)) return <ChoiceChips question={question} label={label} value={value} onChange={onChange} />;
  return (
    <Field
      accessibilityLabel={label}
      value={typeof value === "string" ? value : ""}
      onChangeText={onChange}
      maxLength={MAX_ANSWER_LENGTH}
      multiline={question.kind === "diet"}
      placeholder={question.kind === "diet" ? "Vegetarian, no nuts" : undefined}
    />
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
 * question for each person asks each of `people`, by name. The website's QuestionFields.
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
  const setPerson = (q: RsvpQuestion, length: number, index: number, value: string | string[]) => {
    const next = Array.from({ length }, (_, i) => personAnswer(answers, q.id, i));
    next[index] = value;
    onChange(q.id, next as string[] | string[][]);
  };

  return (
    <View style={{ gap: spacing.lg }}>
      {questions.map((q) => {
        if (isNamesQuestion(q)) {
          const extra = plusOneCount(count, named.length);
          if (extra === 0) return null;
          // In a family, the names asked for are the others they bring.
          const first = Math.max(named.length, 1) + 1;
          return (
            <View key={q.id} style={{ gap: spacing.sm }}>
              <QuestionLabel question={q} />
              {Array.from({ length: extra }, (_, i) => personAnswer(answers, q.id, i)).map((value, i) => (
                <Field
                  key={i}
                  accessibilityLabel={`Name of guest ${i + first}`}
                  placeholder={`Guest ${i + first}'s name`}
                  value={typeof value === "string" ? value : ""}
                  onChangeText={(next) => setPerson(q, extra, i, next)}
                  maxLength={MAX_NAME_LENGTH}
                  autoCapitalize="words"
                />
              ))}
            </View>
          );
        }
        if (q.per === "person" && count > 1) {
          return (
            <View key={q.id} style={{ gap: spacing.md }}>
              <QuestionLabel question={q} />
              {people.map((person, i) => (
                <View key={i} style={{ gap: 6 }}>
                  <Text variant="footnote" tone="tertiary" importantForAccessibility="no" accessibilityElementsHidden>
                    For {person}
                  </Text>
                  <AnswerField
                    question={q}
                    value={personAnswer(answers, q.id, i)}
                    onChange={(value) => setPerson(q, count, i, value)}
                    label={`${q.label}, for ${person}`}
                  />
                </View>
              ))}
            </View>
          );
        }
        // Alone, a question for each person is one answer, kept as a list of one.
        const alone = q.per === "person";
        const value = alone ? personAnswer(answers, q.id, 0) : ((answers[q.id] as string | string[] | undefined) ?? "");
        return (
          <View key={q.id} style={{ gap: spacing.sm }}>
            <QuestionLabel question={q} />
            <AnswerField question={q} value={value} onChange={(next) => (alone ? setPerson(q, 1, 0, next) : onChange(q.id, next))} label={q.label} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.lg, borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg },
  answer: {
    flex: 1,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
  },
  tinted: { gap: spacing.md, borderRadius: radius.md, padding: spacing.lg },
  person: { gap: spacing.md, borderRadius: radius.md, borderWidth: 1, padding: spacing.md },
  addPerson: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
});

