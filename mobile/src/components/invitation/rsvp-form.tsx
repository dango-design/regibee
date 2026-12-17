// The RSVP box on an invitation: the website's RsvpForm
// (src/components/rsvp-form.tsx), with the same answers, checks and words.
// It sends the website's own server action, events.submitRsvp, which saves
// the answer, takes sign-up spots and sends the guest's and host's emails.
// After the RSVP, events.saveRsvpAnswers changes only the answers to the
// host's questions.

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View, type ViewInstance } from "react-native";

import { NO_CONFIRMATION_EMAIL } from "@shared/account-levels";
import { rsvpPromptContext } from "@shared/account-prompt";
import { formatEventDate } from "@shared/events";
import { MAX_COMMENT_LENGTH } from "@shared/event-guest-list";
import {
  RSVP_MESSAGE_AUDIENCE_OPTIONS,
  RSVP_MESSAGE_AUDIENCE_TITLE,
  rsvpMessageAudienceLabel,
  type RsvpMessageAudience,
} from "@shared/audience-icons";
import type { InvitationPageData, RsvpPerson } from "@shared/invitation-page-types";
import { addressFieldHint } from "@shared/exchange-addresses";
import { MAX_PERSON_NAME_LENGTH, firstName, greetingName, namesList, sendRsvpLabel, unnamedGuestName } from "@shared/households";
import {
  MAX_ANSWER_LENGTH,
  MAX_OPTION_LENGTH,
  answerRows,
  isChoice,
  isNamesQuestion,
  missingAnswers,
  personAnswer,
  readAnswers,
  type RsvpAnswers,
  type RsvpQuestion,
} from "@shared/rsvp-questions";
import { describeClaim, formatSlotDate, MAX_CLAIM_NOTE_LENGTH, rowIsOpen, spotsLabel, type GuestSignupRow } from "@shared/signups";

import { Icon, type IconName } from "@/components/icon";
import { useAccentButton } from "@/components/invitation/accent";
import { useReplyEffect } from "@/components/invitation/motion";
import { usePreviewPane } from "@/components/invitation/preview-pane";
import { AccountPrompt } from "@/components/account-prompt";
import { AudienceButton } from "@/components/audience-button";
import { HeaderMenu } from "@/components/header-menu";
import { Button, Chip, Field, FieldLabel, haptic, IconButton, SwitchRow, Text } from "@/components/ui";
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

/** A family member's answer, on the answered RSVP. */
const FAMILY_SUMMARY: Record<Shown, string> = {
  yes: "Going",
  maybe: "Maybe",
  no: "Can't go",
  waitlist: "On the waitlist",
  requested: "Asked to come",
  declined: "Not added",
};

/** The answer just sent, shown until the reloaded invitation brings it back. */
interface Saved {
  status: Shown;
  note: string | null;
  inExchange: boolean;
  picks: Map<string, string>;
  answers: RsvpAnswers;
  /** Everyone else in the family, with their own answer. */
  family: { name: string; status: Shown }[];
  /** Only the answers to the questions changed, so there's no thanks line. */
  answersOnly?: boolean;
  /** Their confirmation email was over a limit, so none is coming. */
  emailSkipped?: boolean;
}

/** One person on the form: someone in the guest's family, or someone they're adding. */
interface PersonCard {
  key: string;
  /** Their guest id. Missing for someone being added. */
  id?: string;
  /** Empty for someone added without a name. */
  name: string;
  /** Their saved name when they have none of their own: "Maria's guest". */
  fallback: string;
  unnamed: boolean;
  kid: boolean;
  email: string;
  /** The family added them, so the guest can rename them, change their email or take them off. */
  editable: boolean;
  answer: Answer | null;
  /** Hasn't answered and nobody picked for them yet: they follow the guest's own answer. */
  follows: boolean;
  /** What they were before: "waitlist" for someone waiting. */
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
    fallback: person.unnamed ? person.name : "",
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

/** A checkbox with its label, for the RSVP form's small choices. */
function CheckRow({ label, checked, onToggle, accessibilityLabel }: { label: string; checked: boolean; onToggle: () => void; accessibilityLabel?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => {
        haptic();
        onToggle();
      }}
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 }}
    >
      <Icon name={checked ? "checkbox" : "checkboxEmpty"} size={22} color={checked ? theme.tint : theme.textTertiary} />
      <Text variant="callout">{label}</Text>
    </Pressable>
  );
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
  mark,
  subline,
  action,
  badge,
  highlight = false,
  boxRef,
  children,
}: {
  heading: string;
  /** Drawn before the heading, such as the answered RSVP's status mark. */
  mark?: React.ReactNode;
  /** A short line under the heading. */
  subline?: string | null;
  action?: React.ReactNode;
  badge?: string | null;
  highlight?: boolean;
  boxRef?: React.Ref<ViewInstance>;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  const box = useSectionBox();
  const accent = useAccentButton();
  return (
    <View ref={boxRef} style={[styles.box, { borderColor: theme.border, backgroundColor: theme.surface }, box]}>
      {highlight ? <GlowingEdge color={accent?.bg ?? theme.tint} /> : null}
      <View style={{ flexDirection: "row", alignItems: mark ? "center" : "flex-start", gap: spacing.sm }}>
        {mark}
        <View style={{ flex: 1 }}>
          <Text variant="title" accessibilityRole="header">
            {heading}
          </Text>
          {subline ? (
            <Text variant="footnote" tone="tertiary">
              {subline}
            </Text>
          ) : null}
        </View>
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
 * The send button, once the guest has picked an answer: it pops in, then
 * swells a little every few seconds, since sending is the one thing left to
 * do. The website's button does the same with a light sweeping across it.
 * Still for people who ask for less motion.
 */
function Pulse({ active, children }: { active: boolean; children: React.ReactNode }) {
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!active) return;
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled || reduce) return;
      scale.setValue(0.96);
      loop = Animated.sequence([
        Animated.spring(scale, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
        Animated.loop(
          Animated.sequence([
            Animated.delay(2600),
            Animated.timing(scale, { toValue: 1.025, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.timing(scale, { toValue: 1, duration: 550, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          ]),
        ),
      ]);
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
      scale.setValue(1);
    };
  }, [active, scale]);
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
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

// When each step of onDemoReply starts, in milliseconds: long enough apart to
// follow. The effect starts just before the form changes, while the send
// button is still there to measure.
const DEMO_STEPS = { start: 150, answer: 800, scroll: 1300, send: 2000, play: 2550, done: 2650, after: 2700 };

/**
 * `onNewToken` gets the guest's own token after someone on the plain event
 * link RSVPs, so the screen can switch to their own link.
 */
export function RsvpForm({
  page,
  onNewToken,
  onNotYou,
  onDemoReply,
}: {
  page: InvitationPageData;
  onNewToken: (token: string) => void;
  /** "Not you?" on a guest's own link: opens the event's plain link. */
  onNotYou: () => void;
  /**
   * The invitation designer's preview: the form answers Going by itself, as a
   * guest would, plays the host's reply effect and calls this once it's done.
   * Nothing is sent.
   */
  onDemoReply?: () => void;
}) {
  const playReplyEffect = useReplyEffect();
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
  // No party to come to: nobody to add, and answers that fit.
  const noParty = exchangeOnly || mealTrain;
  const rows = signup?.rows ?? [];
  const minePicks = () => new Map(rows.filter((r) => r.mine).map((r) => [r.id, r.mine?.note ?? ""]));
  const [picks, setPicks] = useState<Map<string, string>>(minePicks);
  // A name draw people can still join or leave.
  const exchangeOpen = Boolean(exchange) && !everyone && !exchangeOnly && !exchange?.drawn;
  // Everyone else in the guest's family, who they can answer for (src/lib/family-rsvp.ts).
  const savedFamily = guest?.family ?? [];
  const [saved, setSaved] = useState<Saved | null>(null);
  const current: Saved | null =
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
  const asking = Boolean(rsvp.askToJoin) && !guest;
  // Everyone else on the form: the family, then anyone the guest adds.
  const [people, setPeople] = useState<PersonCard[]>(() => savedFamily.map((p) => cardFor(p, exchangeOpen)));
  const nextKey = useRef(0);
  // The guest can post a public message to the comments with the RSVP.
  const canPostPublic = Boolean(rsvp.publicMessage) && !asking;
  // One message box. It goes to the comments, or with "Only the hosts" picked
  // beside its label, to the hosts as a private note. A note already sent starts it private.
  const [message, setMessage] = useState(guest?.note ?? "");
  const [privateMessage, setPrivateMessage] = useState(Boolean(guest?.note) || !canPostPublic);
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
  const accentButton = useAccentButton();
  const pane = usePreviewPane();
  const answersRef = useRef<ViewInstance>(null);
  const sendRef = useRef<ViewInstance>(null);
  const answeredRef = useRef<ViewInstance>(null);
  // Read when it's time, not when the form is drawn: the phone takes a moment
  // to say whether it wants less motion.
  const playDemo = useEffectEvent(() => playReplyEffect("yes", sendRef.current));
  const endDemo = useEffectEvent(() => {
    setSaved({ status: "yes", note: null, inExchange: Boolean(exchange), picks: new Map(), answers: {}, family: [] });
    setSending(false);
    setEditing(false);
    onDemoReply?.();
  });
  // The demo's end takes onDemoReply away, and the last scroll comes after it. So this runs once.
  const [demoing] = useState(Boolean(onDemoReply));
  useEffect(() => {
    if (!demoing) return;
    const steps = [
      // A moment for the preview to be laid out, so there's somewhere to scroll to.
      setTimeout(() => pane?.show(answersRef.current), DEMO_STEPS.start),
      setTimeout(() => setAnswer("yes"), DEMO_STEPS.answer),
      setTimeout(() => pane?.show(sendRef.current), DEMO_STEPS.scroll),
      setTimeout(() => setSending(true), DEMO_STEPS.send),
      setTimeout(playDemo, DEMO_STEPS.play),
      setTimeout(endDemo, DEMO_STEPS.done),
      setTimeout(() => pane?.show(answeredRef.current, false), DEMO_STEPS.after),
    ];
    return () => steps.forEach(clearTimeout);
  }, [demoing, pane]);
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
    const others = savedFamily.filter((p) => p.status === current.status).map((p) => p.name);
    return (
      <RsvpBox heading={SUMMARY[current.status]}>
        <Text variant="callout" tone="tertiary">
          {current.status === "requested"
            ? `You asked to come${others.length > 0 ? ` with ${namesList(others)}` : ""}. We'll email you when the host answers.`
            : "Get in touch with the host if you think this was a mistake."}
        </Text>
      </RsvpBox>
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
    const answerPeople: AnswerPerson[] = [
      ...(current.status !== "no" ? [{ id: guest?.id ?? "", name: "you", answers: current.answers, me: true }] : []),
      ...savedFamily
        .filter((p) => COMING.has(p.status))
        .map((p) => ({ id: p.id, name: p.unnamed ? p.name : firstName(p.name), answers: p.answers ?? {}, me: false })),
    ];
    // A guest changes their answers on their own link. Once RSVPs close, they only see them.
    const answersToken = locked ? null : token;
    const canEditAnswers = Boolean(answersToken) && answerPeople.length > 0 && questions.some((q) => !isNamesQuestion(q));
    const hasDetails = questions.length > 0 || signedUp.length > 0 || Boolean(current.note);
    const answered = (
      <RsvpBox
        boxRef={answeredRef}
        mark={<StatusMark status={current.status} />}
        // One edit control, a small pencil, since changing an answer is rare.
        // Changing the RSVP emails the host again; editing the answers alone
        // doesn't, so with answers to edit it opens a menu with both.
        action={
          locked ? null : canEditAnswers ? (
            <HeaderMenu
              button="edit"
              size="small"
              color={theme.textSecondary}
              accessibilityLabel="Edit"
              title="Edit"
              choices={[
                { label: changeLabel, icon: "calendar", onPress: () => setEditing(true) },
                { label: "Edit answers", icon: "checklist", onPress: () => setEditingAnswers(true) },
              ]}
            />
          ) : (
            <IconButton icon="edit" size={18} color={theme.textSecondary} accessibilityLabel={changeLabel} onPress={() => setEditing(true)} />
          )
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
              : SUMMARY[current.status]
        }
        // The thanks shows only right after saving. On a later visit the heading says it all.
        subline={
          current.status === "waitlist"
            ? "The event is full. If a spot opens up, you're in."
            : saved && !saved.answersOnly
              ? current.status === "no" && current.family.every((p) => p.status === "no")
                ? "Thanks for letting the host know."
                : "Thanks! The host has your answer."
              : null
        }
      >
        {saved?.emailSkipped ? (
          <Text variant="footnote" tone="tertiary">
            {NO_CONFIRMATION_EMAIL} Come back to this invitation to change your RSVP.
          </Text>
        ) : null}
        {/* Each person in the family, with their own answer. */}
        {current.family.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            {current.family.map((person, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View
                  style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: theme.surfaceAlt }}
                >
                  <Text variant="caption" tone="secondary" style={{ fontWeight: "600" }}>
                    {person.name.trim().charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text variant="callout" numberOfLines={1} style={{ flex: 1, fontWeight: "500" }}>
                  {person.name}
                </Text>
                <StatusBadge status={person.status} />
              </View>
            ))}
          </View>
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
            We&apos;ll email you when names are drawn.
          </Text>
        ) : null}
        {/* The answers, sign-ups and note, under a line. */}
        {hasDetails ? (
          <View style={{ gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border, paddingTop: spacing.md }}>
            {questions.length > 0 ? (
              <YourAnswers
                questions={questions}
                people={answerPeople}
                token={answersToken}
                slug={page.slug}
                editing={editingAnswers}
                onEditingChange={setEditingAnswers}
                onSaved={(next) => {
                  setReplies(next);
                  setSaved({ ...current, answers: next, answersOnly: true });
                }}
              />
            ) : null}
            {signedUp.length > 0 && !editingAnswers ? (
              <DetailRow label="You signed up for">
                {signedUp.map((line) => (
                  <Text key={line} variant="callout">
                    {line}
                  </Text>
                ))}
              </DetailRow>
            ) : null}
            {current.note && !editingAnswers ? (
              <DetailRow label="Your private note">
                <Text variant="callout">{current.note}</Text>
              </DetailRow>
            ) : null}
          </View>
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
    // Their name fills in the sign-up screen too, but not "Maria's guest".
    const guestName = guest ? (guest.unnamed ? null : guest.name) : name.trim() || null;
    // Logging in comes back to the guest's own link, where their answer shows.
    return (
      <>
        {answered}
        <AccountPrompt
          context={rsvpPromptContext(page.event.event_type)}
          returnTo={token ? `/e/${page.slug}?g=${encodeURIComponent(token)}` : `/e/${page.slug}`}
          email={guestEmail}
          name={guestName}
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
  // Someone added without a name is "Maria's guest", after the guest.
  const ownName = guest?.name ?? name.trim();
  const label = (card: PersonCard, i: number) =>
    card.name.trim() || card.fallback || (card.unnamed ? (ownName ? unnamedGuestName(ownName) : "Your guest") : `Guest ${i + 2}`);
  const update = (key: string, patch: Partial<PersonCard>) => {
    setError("");
    setPeople((list) => list.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  };
  /** The questions asked of one person, inside their card. */
  const personQuestions = (own: RsvpAnswers, onChange: (next: RsvpAnswers) => void, who: string) =>
    perPerson.length > 0 ? (
      <View style={{ gap: spacing.md }}>
        {perPerson.map((q) => (
          <View key={q.id} style={{ gap: 6 }}>
            <QuestionLabel question={q} small />
            <AnswerField
              question={q}
              value={personAnswer(own, q.id, 0)}
              onChange={(value) => {
                setError("");
                onChange({ ...own, [q.id]: [value] as string[] | string[][] });
              }}
              label={`${q.label}, for ${who}`}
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
  // Each person's own gift exchange choice, as the website sends it.
  const exchangeFor = (card: PersonCard) => {
    if (!exchange || asking) return undefined;
    const a = answerOf(card) ?? "no";
    const coming = a === "yes" || a === "maybe";
    if (everyone) return { join: coming };
    const isIn = exchange.drawn ? card.join : exchangeOnly ? a === "yes" : coming && card.join;
    return { join: isIn, wishlistUrl: card.wishlistUrl, giftIdeas: card.giftIdeas, shippingAddress: card.address };
  };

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
    // The same checks the server makes, so a missing answer shows at once.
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
    const mine = Object.fromEntries(perPerson.map((q) => [q.id, replies[q.id]]).filter(([, v]) => v !== undefined)) as RsvpAnswers;
    setSending(true);
    setError("");
    try {
      const result = await run<{ token?: string; waitlisted?: boolean; requested?: boolean; confirmationSkipped?: true }>("events.submitRsvp", {
        slug: page.slug,
        token,
        name: guest ? undefined : name,
        email: guest ? undefined : email,
        status: answer,
        // One answer for each person, the guest first (src/lib/family-rsvp.ts).
        family: [
          { id: guest?.id ?? "", status: answer, answers: mine },
          ...people.map((card) => ({
            ...(card.id ? { id: card.id } : {}),
            ...(card.editable || !card.id ? { name: card.name.trim(), kid: card.kid, email: card.email.trim().toLowerCase() } : {}),
            status: answerOf(card)!,
            answers: card.answers,
            exchange: exchangeFor(card),
          })),
        ],
        note: privateMessage ? message : "",
        ...(canPostPublic && !privateMessage && message.trim() ? { publicMessage: message } : {}),
        // When everyone gives everyone, the wishlist comes after, in its own step.
        exchange: exchange && !asking
          ? everyone
            ? { join: inExchange, ...(exchange.mailed && inExchange ? { shippingAddress: address } : {}) }
            : { join: inExchange, wishlistUrl, giftIdeas, shippingAddress: address }
          : undefined,
        signups: signup && !asking ? (answer === "no" ? [] : [...picks].map(([itemId, itemNote]) => ({ itemId, note: itemNote }))) : undefined,
        // The questions asked once, for everyone coming.
        answers: Object.fromEntries(onceQuestions.map((q) => [q.id, replies[q.id]]).filter(([, v]) => v !== undefined)) as RsvpAnswers,
      });
      haptic("success");
      // Going or Maybe gets the host's reply effect. A request or a place on
      // the waitlist isn't a yes yet.
      if (answer !== "no" && !result?.requested && !result?.waitlisted) playReplyEffect(answer);
      setSaved({
        status: result?.requested ? "requested" : result?.waitlisted ? "waitlist" : answer,
        family: people.map((card, i) => ({ name: label(card, i), status: answerOf(card)! })),
        note: privateMessage ? message.trim() || null : null,
        inExchange,
        picks: answer === "no" ? new Map() : new Map(picks),
        answers: replies,
        emailSkipped: Boolean(result?.confirmationSkipped),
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
      <View ref={answersRef} accessibilityRole="radiogroup" accessibilityLabel="Your answer" style={{ flexDirection: "row", gap: spacing.sm }}>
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
              Your party
            </Text>
            {room > 0 ? (
              <Text variant="footnote" tone="tertiary">
                Up to {maxPartySize} people
              </Text>
            ) : null}
          </View>

          {attending && perPerson.length > 0 ? (
            <View style={[styles.person, { borderColor: theme.tint, backgroundColor: theme.surface }]}>
              <Text variant="callout" style={{ fontWeight: "600" }}>
                {guest?.name ?? (name.trim() || "You")}
                <Text variant="callout" tone="tertiary">
                  {" · you"}
                </Text>
              </Text>
              {personQuestions(replies, setReplies, "you")}
            </View>
          ) : null}

          {people.map((card, i) => {
            const a = answerOf(card);
            const coming = comingOf(card);
            const who = label(card, i);
            const own = card.editable || !card.id;
            return (
              <View key={card.key} style={[styles.person, { borderColor: coming ? theme.tint : theme.border, backgroundColor: theme.surface }]}>
                {own ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                    <View style={{ flex: 1 }}>
                      <Field
                        accessibilityLabel={`Name of ${who}`}
                        placeholder={card.fallback || "Name"}
                        value={card.name}
                        onChangeText={(value) => update(card.key, { name: value })}
                        maxLength={MAX_PERSON_NAME_LENGTH}
                        autoCapitalize="words"
                      />
                    </View>
                    {askKids ? (
                      <CheckRow label="Child" accessibilityLabel={`${who} is a child`} checked={card.kid} onToggle={() => update(card.key, { kid: !card.kid })} />
                    ) : null}
                    {!noParty ? (
                      <IconButton
                        icon="close"
                        size={18}
                        color={theme.textTertiary}
                        accessibilityLabel={`Remove ${who}`}
                        onPress={() => {
                          setError("");
                          setPeople((list) => list.filter((p) => p.key !== card.key));
                        }}
                      />
                    ) : null}
                  </View>
                ) : (
                  <Text variant="callout" style={{ fontWeight: "600" }}>
                    {card.name || who}
                    {card.kid ? (
                      <Text variant="callout" tone="tertiary">
                        {" · Child"}
                      </Text>
                    ) : null}
                  </Text>
                )}
                <View accessibilityLabel={`Answer for ${who}`} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" }}>
                  {allAnswers.map(({ value, label: text }) => (
                    <Chip
                      key={value}
                      label={text}
                      selected={a === value}
                      onPress={() => {
                        haptic();
                        update(card.key, { answer: value, follows: false });
                      }}
                    />
                  ))}
                  {card.saved === "waitlist" && a === "yes" ? (
                    <Text variant="footnote" tone="tertiary">
                      On the waitlist
                    </Text>
                  ) : null}
                </View>
                {own && !asking ? (
                  <Field
                    accessibilityLabel={`Email for ${who}`}
                    placeholder={`${card.name.trim() ? `${firstName(card.name)}'s` : "Their"} email (optional)`}
                    value={card.email}
                    onChangeText={(value) => update(card.key, { email: value })}
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={254}
                  />
                ) : null}
                {coming ? personQuestions(card.answers, (next) => update(card.key, { answers: next }), who) : null}
                {exchangeOpen && coming ? (
                  <CheckRow label="In the gift exchange" checked={card.join} onToggle={() => update(card.key, { join: !card.join })} />
                ) : null}
                {exchange && !everyone && (exchangeOpen ? coming && card.join : exchange.drawn ? card.join : exchangeOnly && a === "yes") ? (
                  <View style={{ gap: spacing.md }}>
                    <Field
                      label="Wishlist"
                      value={card.wishlistUrl}
                      onChangeText={(v) => update(card.key, { wishlistUrl: v })}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                    />
                    <Field label="Gift ideas" value={card.giftIdeas} onChangeText={(v) => update(card.key, { giftIdeas: v })} multiline maxLength={1000} />
                    {exchange.mailed ? (
                      <Field
                        label="Shipping address"
                        value={card.address}
                        onChangeText={(v) => update(card.key, { address: v })}
                        multiline
                        maxLength={300}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}

          {room > 0 && !noParty ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                haptic();
                setError("");
                const key = `new${nextKey.current++}`;
                setPeople((list) => [
                  ...list,
                  {
                    key,
                    name: "",
                    fallback: "",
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
              style={({ pressed }) => [styles.addPerson, { borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}
            >
              <Icon name="add" size={16} color={theme.tint} />
              <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
                Add a person
              </Text>
            </Pressable>
          ) : null}
          {people.some((p) => (p.editable || !p.id) && p.email.trim()) ? (
            <Text variant="footnote" tone="tertiary">
              Anyone with an email gets their own invitation updates.
            </Text>
          ) : null}
        </View>
      ) : null}

      {anyoneComing && onceQuestions.length > 0 ? (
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

      {/* The message goes to the comments for guests and hosts to see, or to
          the hosts alone. The choice sits on the label's row, beside the box it's about. */}
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, minHeight: 28 }}>
          <FieldLabel>{canPostPublic ? "Message" : "Message to the host"}</FieldLabel>
          {canPostPublic ? (
            <AudienceButton<RsvpMessageAudience>
              pill
              value={privateMessage ? "hosts" : "comments"}
              options={RSVP_MESSAGE_AUDIENCE_OPTIONS}
              title={RSVP_MESSAGE_AUDIENCE_TITLE}
              accessibilityLabel={rsvpMessageAudienceLabel(privateMessage ? "hosts" : "comments")}
              onChange={(next) => setPrivateMessage(next === "hosts")}
            />
          ) : null}
        </View>
        <Field
          accessibilityLabel={canPostPublic ? "Message" : "Message to the host"}
          value={message}
          onChangeText={setMessage}
          multiline
          maxLength={privateMessage ? 1000 : MAX_COMMENT_LENGTH}
          placeholder={answer === "no" ? "Sorry to miss it! Have a great time." : mealTrain ? "Happy to help!" : "Congrats! Can't wait."}
        />
      </View>

      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <View ref={sendRef} style={{ gap: spacing.sm }}>
        <Pulse active={answer !== null && !sending}>
          <Button
            title={asking ? "Ask to join" : noParty ? "Send" : sendRsvpLabel(1 + people.length)}
            loading={sending}
            onPress={send}
            colors={accentButton}
            style={{ height: 58 }}
          />
        </Pulse>
        {responded ? <Button title="Cancel" variant="ghost" disabled={sending} onPress={() => setEditing(false)} /> : null}
      </View>
    </RsvpBox>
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
 * order. The website's combineAnswers.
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
 * The family's answers to the host's questions, after they RSVP: the website's
 * YourAnswers. Every question that applies shows, so they see
 * what they skipped and what the host added later, and with their link and
 * RSVPs still open they can fill in or change their answers here.
 */
function YourAnswers({
  questions,
  people,
  token,
  slug,
  editing,
  onEditingChange: setEditing,
  onSaved,
}: {
  questions: RsvpQuestion[];
  /** The guest if they're coming, then everyone in their family coming. */
  people: AnswerPerson[];
  /** The guest's token, or null when they can't change their answers. */
  token: string | null;
  slug: string;
  /** The card's edit menu opens the form, so the card holds whether it's open. */
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  onSaved: (answers: RsvpAnswers) => void;
}) {
  const { run } = useRunEventAction();
  const theme = useTheme();
  const asked = questions.filter((q) => !isNamesQuestion(q));
  const answers = combineAnswers(asked, people);
  const [replies, setReplies] = useState<RsvpAnswers>(answers);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const accentButton = useAccentButton();
  if (people.length === 0) return null;
  // Each answer for each person names them when there's more than one.
  const named = people.length > 1 ? people.map((p) => (p.me ? "You" : p.name)) : [];
  const rows = answerRows(asked, answers, people.length, "You", named, null);
  // Read-only, an unanswered question has nothing to show.
  const shown = token ? rows : rows.filter((row) => row.value);
  const required = missingAnswers(asked, answers, people.length, named, false).filter((q) => q.required).length;
  const labels = people.map((p) => (p.me ? "you" : p.name));

  async function save() {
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
    const mine = { ...once, ...(me >= 0 ? ownOf(me) : {}) } as RsvpAnswers;
    setSending(true);
    setError("");
    try {
      await run("events.saveRsvpAnswers", {
        slug,
        token,
        answers: mine,
        people: people.flatMap((p, i) => (p.me ? [] : [{ id: p.id, answers: ownOf(i) }])),
      });
      haptic("success");
      onSaved(mine);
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
          questions={asked}
          answers={replies}
          onChange={(id, value) => {
            setError("");
            setReplies((now) => ({ ...now, [id]: value }));
          }}
          people={labels}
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
              // The form opens next time on the answers as saved.
              setReplies(answers);
              setEditing(false);
              setError("");
            }}
          />
        </View>
      </View>
    );
  }

  if (shown.length === 0) return null;
  return (
    <View style={{ gap: spacing.md }}>
      {shown.map((row) => (
        <DetailRow key={row.id} label={row.label}>
          {row.parts ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {row.parts.map((part, i) => (
                <View key={i} style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                  <Text variant="footnote">
                    <Text variant="footnote" tone="tertiary">
                      {part.who}
                    </Text>{" "}
                    {part.text}
                  </Text>
                </View>
              ))}
            </View>
          ) : row.value ? (
            <Text variant="callout">{row.value}</Text>
          ) : (
            <Text variant="callout" tone="tertiary" style={{ fontStyle: "italic" }}>
              Not answered
            </Text>
          )}
        </DetailRow>
      ))}
      {token && required > 0 ? (
        <Button
          title={`Answer ${required} ${required === 1 ? "question" : "questions"}`}
          size="small"
          style={{ alignSelf: "flex-start" }}
          onPress={() => {
            haptic();
            setEditing(true);
          }}
        />
      ) : null}
    </View>
  );
}

/** One detail on the answered RSVP: a small label over its value. Like the website's DetailRow. */
function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 4 }}>
      <Text variant="caption" tone="tertiary">
        {label}
      </Text>
      {children}
    </View>
  );
}

/** The answer as a round mark beside the answered RSVP's heading. "Yes" takes the invitation's accent. */
function StatusMark({ status }: { status: Shown }) {
  const theme = useTheme();
  const accent = useAccentButton();
  const [bg, fg] =
    status === "yes"
      ? [accent?.bg ?? theme.tint, accent?.fg ?? theme.onTint]
      : status === "maybe" || status === "waitlist"
        ? [theme.accentSoft, theme.onAccentSoft]
        : [theme.surfaceAlt, theme.textTertiary];
  const icon: IconName = status === "yes" ? "check" : status === "maybe" ? "info" : status === "waitlist" ? "clock" : "close";
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: bg }}
    >
      <Icon name={icon} size={20} color={fg} weight="semibold" />
    </View>
  );
}

/** A family member's answer as a small colored badge. Like the website's STATUS_BADGE. */
function StatusBadge({ status }: { status: Shown }) {
  const theme = useTheme();
  const [bg, fg] =
    status === "yes"
      ? [theme.successSoft, theme.success]
      : status === "maybe" || status === "waitlist"
        ? [theme.accentSoft, theme.onAccentSoft]
        : [theme.surfaceAlt, theme.textTertiary];
  return (
    <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: bg }}>
      <Text variant="caption" style={{ color: fg, fontWeight: "600" }}>
        {FAMILY_SUMMARY[status]}
      </Text>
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

/**
 * The host's RSVP questions as a list, for a guest changing their answers
 * after they RSVP'd, and for the questions asked once on the RSVP form. A
 * question for each person asks each of `people`, by name. The website's
 * QuestionFields, without the old plus-ones' names question, which the form
 * no longer asks.
 */
function QuestionFields({
  questions,
  answers,
  onChange,
  people,
}: {
  questions: RsvpQuestion[];
  answers: RsvpAnswers;
  onChange: (id: string, value: string | string[] | string[][]) => void;
  /** Who each person is, in order: "you", then the family's people coming. */
  people: string[];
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

