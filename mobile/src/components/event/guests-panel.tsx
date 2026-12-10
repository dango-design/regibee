// An event's guest list for its hosts: RSVP counts, adding guests, sending
// invitations and reminders, and each guest's details. With the website's
// composer (data.sendSetup), Send invitations, Remind and Select's "Email N"
// open the composer screen (src/app/event-send.tsx) for those guests. The website's
// EventGuestManager (src/components/event-guest-manager.tsx), in its words,
// running the same server actions.

import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, Share, StyleSheet, View } from "react-native";

import { canEditEvent, pageRole } from "@shared/event-host-roles";
import type { EventPageData } from "@shared/events-page-types";
import {
  exchangeKind,
  guestPartyLimitNote,
  parseGuestList,
  RSVP_LABELS,
  summarizeRsvps,
  type EventGuest,
  type ParsedGuest,
  type RsvpStatus,
} from "@shared/events";
import { familiesTogether, familyOf, householdKey, householdName, inFamily } from "@shared/households";
import { canEmail, emailLabel } from "@shared/guest-emails";
import { STOPPED_LABEL, stoppedNotice } from "@shared/email-bounces";
import { spotsLeft as spotsLeftFor } from "@shared/event-rsvp-rules";
import { memberCountLabel } from "@shared/groups";
import { answerLabel, answerLines, storedAnswers } from "@shared/rsvp-questions";
import { MESSAGE_SOURCE_LABELS, messageOf } from "@shared/guest-messages";
import { formatPhone, textQueue } from "@shared/text-invites";
import {
  DEFAULT_REMINDER_NOTE,
  MAX_REMINDER_NOTE_LENGTH,
  remindableGuests,
  unremindableGuests,
} from "@shared/event-updates";
import { guestSendState } from "@shared/event-sends";
import { SEEN_LABELS, SEEN_STATES, seenCounts as countSeen, seenState, type SeenState } from "@shared/guest-opens";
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
} from "@shared/guest-tags";

import { ChoiceSheet } from "@/components/choice-sheet";
import { CombineSheet } from "@/components/event/combine-sheet";
import { GuestRowsFields, useGuestRows } from "@/components/event/guest-rows";
import { HeaderMenu } from "@/components/header-menu";
import { CAN_PICK_CONTACTS, useContactPicker } from "@/components/contact-picker";
import { InviteFollowed } from "@/components/event/invite-followed";
import { ManageTags, SelectBox, TagChip, TagPicker } from "@/components/event/guest-tags";
import { JoinRequests } from "@/components/event/join-requests";
import { EmailChangeRequests } from "@/components/event/email-change-requests";
import { ResponsesCard } from "@/components/event/responses-card";
import { TextInvitesCard } from "@/components/event/text-invites-card";
import { Icon } from "@/components/icon";
import { Button, Card, Chip, Divider, Field, haptic, Pill, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { openComposer } from "@/lib/event-sends-data";
import { useRunEventAction } from "@/lib/events-data";
import { initials } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";

type Filter = "all" | RsvpStatus;

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * What the guest was sent: "Not sent yet", "Save the date sent Oct 15",
 * "Invited Nov 15, reminded Dec 1" or "Invited in person". The website's sentLine.
 */
function sentLine(guest: EventGuest): string {
  const state = guestSendState(guest);
  const at = state.at ? ` ${formatShortDate(state.at)}` : "";
  const reminded = guest.invited_at && guest.reminded_at ? `, reminded ${formatShortDate(guest.reminded_at)}` : "";
  return `${state.label}${at}${reminded}`;
}

// The actions that add guests, whose notices show by the add card.
const ADD_ACTIONS = new Set(["add", "group", "followed", "copy"]);

const STATUS_TONE = {
  yes: "success",
  maybe: "accent",
  no: "neutral",
  pending: "tint",
  waitlist: "accent",
  // Requests show in JoinRequests, not on the list.
  requested: "tint",
  declined: "neutral",
} as const;

/** "Added 2 guests. 1 already on the list." */
function addedText(added: number, skipped: number) {
  return `${added === 1 ? "Added 1 guest" : `Added ${added} guests`}${skipped ? `. ${skipped} already on the list.` : ""}`;
}

function csvCell(value: string | number | null) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The website's "Download CSV", as text to share from the phone. */
function guestListCsv(data: EventPageData) {
  const { guests, questions, signupsByGuest: signups } = data;
  const askKids = data.event.ask_kids;
  const hasExchange = Boolean(data.exchange);
  const tags = data.tags ?? [];
  // One row per person, with their family when they're in one (src/lib/households.ts).
  const familyName = (g: EventGuest) => (familyOf(g, guests).length >= 2 ? householdName(familyOf(g, guests)) : "");
  const families = guests.some((g) => familyOf(g, guests).length >= 2);
  const kids = askKids || guests.some((g) => g.is_kid);
  const rows = [
    [
      "Name",
      ...(families ? ["Family"] : []),
      "Email",
      "RSVP",
      ...(kids ? ["Child"] : []),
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
      ...(families ? [familyName(g)] : []),
      g.email ?? (g.email_hidden ? "Private" : null),
      RSVP_LABELS[g.rsvp_status],
      ...(kids ? [g.is_kid ? "Child" : ""] : []),
      ...(hasExchange ? [g.in_exchange ? "In" : ""] : []),
      ...(signups ? [(signups[g.id] ?? []).join("; ")] : []),
      ...(tags.length > 0 ? [tagsCsvCell(g, tags)] : []),
      ...questions.map((q) => {
        const answer = storedAnswers(g.answers)[q.id];
        return Array.isArray(answer) ? answer.filter(Boolean).join("; ") : (answer ?? "");
      }),
      g.rsvp_note,
      ...[g.invited_at, g.email_delivered_at, g.email_bounced_at, g.email_opened_at, g.first_opened_at, g.last_opened_at].map(
        (at) => (at ? new Date(at).toISOString().slice(0, 10) : "")
      ),
    ]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

export function GuestsPanel({ data }: { data: EventPageData }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const { event, guests } = data;
  // A co-host who can only view sees the counts, filters, guests and answers,
  // with nothing to add, send, text or edit, like the website. They see tags
  // too, but can't change them.
  const viewOnly = !canEditEvent(pageRole(data));
  // Guest tags (src/lib/guest-tags.ts). Builds of the website before tags send none.
  const tags = data.tags ?? [];
  const [chosenTag, setTagFilter] = useState<TagFilter>(ALL_TAGS);
  const tagFilter = liveTagFilter(tags, chosenTag);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [managingTags, setManagingTags] = useState(false);
  // "Make a family", while its sheet is open (planCombine in src/lib/households.ts).
  const [combining, setCombining] = useState(false);
  // The RSVP filters count the guests with the chosen tag. The numbers at the top count everyone.
  const tagged = guestsWithTag(guests, tagFilter);
  const summary = summarizeRsvps(tagged);
  const allSummary = summarizeRsvps(guests);
  const filteringTag = tags.find((t) => t.id === tagFilter) ?? null;
  // The event's limit on how many come, or null for none. A yes past it joins the waitlist.
  const capacity = event.capacity ?? null;
  const spotsLeft = spotsLeftFor(capacity, guests);
  const [filter, setFilter] = useState<Filter>("all");
  // Under "No reply": who opened their link and who hasn't (src/lib/guest-opens.ts).
  const [seen, setSeen] = useState<"all" | SeenState>("all");
  // The note for "Remind everyone who hasn't replied", while it's open.
  const [reminderNote, setReminderNote] = useState<string | null>(null);
  // The add guests form: a name and an optional email on each row, or a
  // family, like the website's GuestRowsForm (src/components/guest-rows-form.tsx).
  const form = useGuestRows();
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  // `from` is the action it came from, so a notice about adding guests can
  // show next to the add card when that sits below the list.
  const [message, setMessage] = useState<{ text: string; error: boolean; from?: string } | null>(null);
  // The name for "Save as a group", while it's being typed.
  const [groupDraft, setGroupDraft] = useState<string | null>(null);
  // Whether that name is for a new group of the chosen guests ("Add to a
  // group"), not the whole list ("Save as a group").
  const [groupForChosen, setGroupForChosen] = useState(false);
  const [pickingFollowed, setPickingFollowed] = useState(false);
  // Which list of choices is open: the host's groups, or their other events.
  const [choosing, setChoosing] = useState<"group" | "copy" | "tag" | "addTo" | null>(null);
  // The guests "Text invitations" walks through, taken when it started.
  const [texting, setTexting] = useState<EventGuest[] | null>(null);
  // Whether the list was empty when the screen opened (see addFirst below).
  const [startedEmpty] = useState(guests.length === 0);
  // Open from the start on a new event, so it stays open as guests are added.
  const [addOpen, setAddOpen] = useState(startedEmpty);
  const [copyOpen, setCopyOpen] = useState(false);
  // Builds of the website before it sent these get none.
  const followedPeople = data.followedPeople ?? [];
  // With it, sending opens the composer for the guests picked (@shared/event-sends).
  // Older websites don't send it: then Send invitations and Remind send as before.
  const sendSetup = data.sendSetup;

  // When the panel opened, for "at most one reminder a day".
  const [now] = useState(() => Date.now());
  // Matches sendEventInvites: guests who already replied, including people
  // who added themselves from the event link, don't need the invitation. A
  // guest whose email is private still gets it (src/lib/guest-emails.ts).
  // Addresses that bounced twice in a row aren't emailed (src/lib/email-bounces.ts).
  const emailable = (g: (typeof guests)[number]) => canEmail(g) && !g.email_stopped;
  const uninvited = guests.filter((g) => emailable(g) && !g.invited_at && g.rsvp_status === "pending");
  // Matches sendEventReminders (src/lib/event-updates.ts).
  const remindable = remindableGuests(guests, now, emailable);
  const remindStopped = remindableGuests(guests, now, canEmail).length - remindable.length;
  const unremindable = unremindableGuests(guests, canEmail).length;
  const withoutEmail = guests.filter((g) => !canEmail(g)).length;
  const textable = textQueue(guests);
  // Everyone not sent the invitation yet, by email or by text.
  const notSent = guests.filter((g) => !g.invited_at && g.rsvp_status === "pending" && (canEmail(g) || g.phone)).length;
  // How far each guest got with the invitation, among the guests the tag filter shows.
  const seenCounts = countSeen(tagged);
  const seenTotal = SEEN_STATES.reduce((sum, state) => sum + seenCounts[state], 0);
  const shown = (filter === "all" ? tagged : tagged.filter((g) => g.rsvp_status === filter)).filter(
    (g) => filter !== "pending" || seen === "all" || seenState(g) === seen
  );
  const selectedGuests = guests.filter((g) => selected.has(g.id));
  const pastePreview = useMemo(() => parseGuestList(pasted), [pasted]);
  // Opens a guest's details, as tapping their row does. A co-host who can
  // only view has no details screen to open, so names don't open anything.
  const openGuest = viewOnly
    ? undefined
    : (guestId: string) => router.push({ pathname: "/event-guest", params: { eventId: event.id, guestId } });
  const kidsComing = guests.filter((g) => g.rsvp_status === "yes").reduce((sum, g) => sum + (g.kids_count ?? 0), 0);
  const everyoneGives = exchangeKind(data.exchange) === "everyone";

  async function attempt<R>(key: string, work: () => Promise<R>, done?: (result: R) => string | void) {
    setBusy(key);
    setMessage(null);
    try {
      const result = await work();
      haptic("success");
      const text = done?.(result);
      if (text) setMessage({ text, error: false, from: key });
      return result;
    } catch (e) {
      setMessage({ text: errorMessage(e), error: true, from: key });
      return null;
    } finally {
      setBusy(null);
    }
  }

  function add(list: (ParsedGuest & { phone?: string | null })[], from: "rows" | "pasted") {
    return attempt(
      "add",
      () => run<{ added: number; alreadyListed: number }>("events.addEventGuests", event.id, list),
      (r) => {
        if (from === "rows") form.reset();
        else {
          setPasted("");
          setPasting(false);
        }
        return addedText(r.added, r.alreadyListed);
      }
    );
  }

  /** Puts a contact in the first empty row, or a new row, for the host to check and add. */
  function fillRow(name: string, email: string, phone: string | null) {
    setPasting(false);
    setMessage(null);
    form.fill(name, email, phone);
  }

  const contacts = useContactPicker(fillRow, (text) => setMessage({ text, error: true, from: "add" }));

  function addRows() {
    const list = form.read();
    if (list) add(list, "rows");
  }

  function addPasted() {
    if (pastePreview.guests.length === 0) {
      setMessage({ text: "Paste one guest per line, like: Glinda Upland, glinda@example.com", error: true, from: "add" });
      return;
    }
    add(pastePreview.guests, "pasted");
  }

  function sendInvites() {
    const count = uninvited.length;
    Alert.alert(
      `Email the invitation to ${count === 1 ? "1 guest" : `${count} guests`} now?`,
      data.replyToEmail ? `Replies go to ${data.replyToEmail}.` : undefined,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Send",
          onPress: () =>
            attempt(
              "invite",
              () => run<{ sent: number }>("events.sendEventInvites", event.id),
              (r) => `Sent ${r.sent === 1 ? "1 invitation" : `${r.sent} invitations`}`
            ),
        },
      ]
    );
  }

  /** "Remind everyone who hasn't replied": the invitation again, with the host's note. */
  async function sendReminders(note: string) {
    const result = await attempt(
      "remind",
      () => run<{ sent: number }>("events.sendEventReminders", event.id, { note }),
      (r) => `Sent ${r.sent === 1 ? "1 reminder" : `${r.sent} reminders`}`
    );
    if (result) setReminderNote(null);
  }

  // These are sheets, not system alerts: Android's alert shows at most three
  // buttons, and a host can have more groups or events than that.
  const groupChoices = data.groups.map((group) => ({
    key: group.id,
    label: `${group.name} (${memberCountLabel(group.memberCount)})`,
    onPress: () => {
      attempt(
        "group",
        () => run<{ added: number; alreadyListed: number }>("events.inviteGroupToEvent", event.id, group.id),
        (r) => addedText(r.added, r.alreadyListed)
      );
    },
  }));

  function inviteFollowed(publicIds: string[]) {
    attempt(
      "followed",
      () => run<{ added: number; alreadyListed: number }>("events.inviteFollowedPeople", event.id, publicIds),
      (r) => {
        setPickingFollowed(false);
        return addedText(r.added, r.alreadyListed);
      }
    );
  }

  const copyChoices = data.copySources.map((source) => ({
    key: source.id,
    label: `${source.title} (${source.guestCount === 1 ? "1 guest" : `${source.guestCount} guests`})`,
    onPress: () => {
      attempt(
        "copy",
        () => run<{ added: number; alreadyListed: number }>("events.copyGuestsFromEvent", event.id, source.id),
        (r) => addedText(r.added, r.alreadyListed)
      );
    },
  }));

  /**
   * Select → "Take out of family": each chosen guest in a family leaves it and
   * keeps their own link and answer. A family left with one person is someone
   * on their own again. Rare, so it asks first and names everyone it changes,
   * as the website's TakeOutDialog does.
   */
  function confirmTakeOut() {
    const leaving = selectedGuests.filter((g) => inFamily(g, guests));
    if (leaving.length === 0) return;
    const count = leaving.length;
    Alert.alert(
      count === 1 ? `Take ${leaving[0].name} out of their family?` : `Take ${count} people out of their families?`,
      [
        ...leaving.map((g) => `${g.name} · ${householdName(familyOf(g, guests))}`),
        "",
        "They keep their own link and answer, but can't answer for anyone else.",
      ].join("\n"),
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Take out",
          style: "destructive",
          onPress: () =>
            attempt(
              "family",
              async () => {
                for (const g of leaving) await run("events.leaveFamily", event.id, g.id);
              },
              () => {
                setSelected(new Set());
                setSelecting(false);
                return count === 1 ? "Took 1 person out of their family" : `Took ${count} people out of their families`;
              },
            ),
        },
      ],
    );
  }

  /** "Save to a group": the chosen guests go in a group, or a new one when groupId is null. */
  function addChosenToGroup(groupId: string | null, groupName: string) {
    const ids = selectedGuests.map((g) => g.id);
    attempt(
      "group-add",
      () => run<{ groupId: string; added: number; alreadyListed: number }>("events.addGuestsToGroup", event.id, ids, groupId, groupId ? null : groupName),
      (r) => {
        setGroupDraft(null);
        setGroupForChosen(false);
        setSelected(new Set());
        setSelecting(false);
        return `${r.added === 0 ? "Nobody new added" : `Added ${r.added} to “${groupName}”`}${r.alreadyListed ? `. ${r.alreadyListed} already in it.` : ""}`;
      }
    );
  }

  const addToGroupChoices = [
    ...data.groups.map((group) => ({
      key: group.id,
      label: `${group.name} (${memberCountLabel(group.memberCount)})`,
      onPress: () => addChosenToGroup(group.id, group.name),
    })),
    {
      key: "new",
      label: "New group…",
      onPress: () => {
        setGroupForChosen(true);
        setGroupDraft(filteringTag?.name ?? event.title);
      },
    },
  ];

  function saveAsGroup() {
    const groupName = groupDraft?.trim() ?? "";
    if (!groupName) return;
    if (groupForChosen) {
      addChosenToGroup(null, groupName);
      return;
    }
    attempt(
      "group-save",
      () => run<{ groupId: string }>("events.saveGuestListAsGroup", event.id, groupName, filteringTag?.id ?? null),
      (r) => {
        setGroupDraft(null);
        router.push({ pathname: "/events/group/[groupId]", params: { groupId: r.groupId } });
        return `Saved “${groupName}” as a group`;
      }
    );
  }

  // Adding guests is the first thing to do on a new event, so with nobody on
  // the list the card is open above it. Once there are guests, it sits below
  // the list, closed. Where it sits is fixed when the screen opens, so the
  // card doesn't jump away after the first guests are added. The website's
  // EventGuestManager does the same.
  const addFirst = startedEmpty || guests.length === 0;
  const addShown = addOpen || guests.length === 0;
  // Copying a whole guest list helps on a new event. Later it's tucked behind a link.
  const copyShown = startedEmpty || copyOpen;
  const notice = message ? (
    <Text variant="footnote" tone={message.error ? "danger" : "success"} accessibilityLiveRegion="polite">
      {message.text}
    </Text>
  ) : null;
  // Below the list, an add's notice shows under the add card, where the host tapped.
  const noticeByAdd = !addFirst && message?.from !== undefined && ADD_ACTIONS.has(message.from);

  const addSection = (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
        {addFirst ? (
          <Text variant="headline" accessibilityRole="header">
            Add guests
          </Text>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: addShown }}
            onPress={() => {
              haptic();
              if (!addOpen) form.setFocusRowId(form.rows[0]?.id ?? null);
              setAddOpen(!addOpen);
            }}
            hitSlop={8}
            style={({ pressed }) => ({
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
              minHeight: 44,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Icon name="personAdd" size={18} color={theme.tint} />
            <Text variant="headline">Add guests</Text>
            <Icon name={addShown ? "chevronUp" : "chevronDown"} size={14} color={theme.textTertiary} weight="semibold" />
          </Pressable>
        )}
        {addShown ? (
          <Button
            title={pasting ? "Type them in" : "Paste a list"}
            size="small"
            variant="ghost"
            onPress={() => {
              setPasting(!pasting);
              form.setFocusRowId(null);
            }}
          />
        ) : null}
      </View>
      {addShown ? (
        <>
          {pasting ? (
            <>
              <Field
                value={pasted}
                onChangeText={setPasted}
                multiline
                placeholder={"Glinda Upland, glinda@example.com\nElphaba Thropp <elphie@example.com>\nNessa Thropp"}
                hint="One guest per line: name and email."
                autoCapitalize="words"
                accessibilityLabel="Guest list"
              />
              {pasted.trim() ? (
                <Text variant="footnote" tone="tertiary">
                  {pastePreview.guests.length === 1 ? "1 guest" : `${pastePreview.guests.length} guests`} ready to add
                  {pastePreview.skipped.length > 0
                    ? `. ${pastePreview.skipped.length === 1 ? "1 line" : `${pastePreview.skipped.length} lines`} couldn't be read: ${pastePreview.skipped.slice(0, 3).join("; ")}`
                    : ""}
                </Text>
              ) : null}
              <Button
                title="Add guests"
                icon="personAdd"
                size="medium"
                loading={busy === "add"}
                onPress={addPasted}
              />
            </>
          ) : (
            <>
              <GuestRowsFields form={form} busy={busy === "add"} onSubmit={addRows}>
                {CAN_PICK_CONTACTS ? (
                  <Button
                    title="Add from contacts"
                    icon="contacts"
                    size="small"
                    variant="secondary"
                    disabled={busy === "add"}
                    onPress={contacts.open}
                  />
                ) : null}
              </GuestRowsFields>
            </>
          )}
          {followedPeople.length > 0 || data.groups.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border, paddingTop: spacing.md }}>
              {followedPeople.length > 0 ? (
                <Button
                  title="Invite people you follow"
                  icon="personAdd"
                  size="small"
                  variant="secondary"
                  onPress={() => setPickingFollowed(true)}
                />
              ) : null}
              {data.groups.length > 0 ? (
                <Button title="Invite a group…" icon="people" size="small" variant="secondary" loading={busy === "group"} onPress={() => setChoosing("group")} />
              ) : null}
            </View>
          ) : null}
          {/* Its own block under the invite row, as on the website. */}
          {copyShown && data.copySources.length > 0 ? (
            <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border, paddingTop: spacing.md }}>
              <Button
                title="Copy guests from another event…"
                icon="copy"
                size="medium"
                variant="secondary"
                loading={busy === "copy"}
                onPress={() => setChoosing("copy")}
              />
            </View>
          ) : null}
          {!copyShown && data.copySources.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                haptic();
                setCopyOpen(true);
                setChoosing("copy");
              }}
              style={({ pressed }) => ({ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
            >
              <Text variant="footnote" tone="tertiary" style={{ fontWeight: "500" }}>
                Copy guests from another event
              </Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </Card>
  );

  // Opens under the add card, wherever that sits.
  const followedPicker = pickingFollowed ? (
    <InviteFollowed
      people={followedPeople}
      busy={busy === "followed"}
      onInvite={inviteFollowed}
      onClose={() => setPickingFollowed(false)}
    />
  ) : null;

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={styles.stats}>
        <Stat
          label={capacity ? `Going, of ${capacity}` : "Going"}
          value={allSummary.attending}
          detail={[
            `${allSummary.yes === 1 ? "1 RSVP" : `${allSummary.yes} RSVPs`}${
              event.ask_kids && kidsComing > 0 ? `, ${kidsComing} ${kidsComing === 1 ? "child" : "children"}` : ""
            }`,
            spotsLeft === 0 ? "Full" : null,
            allSummary.waitlist > 0 ? `${allSummary.waitlist} waiting` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Stat label="Maybe" value={allSummary.maybeHeadcount} detail={allSummary.maybe === 1 ? "1 RSVP" : `${allSummary.maybe} RSVPs`} />
        <Stat label="Can't go" value={allSummary.no} />
        <Stat label="No reply" value={allSummary.pending} detail={`${allSummary.invited} of ${allSummary.guests} invited`} />
      </View>
      <ResponsesCard questions={data.questions} guests={guests} onOpenGuest={openGuest} />

      {texting ? (
        <TextInvitesCard
          data={data}
          guests={texting}
          onDone={(texted) => {
            setTexting(null);
            if (texted > 0) setMessage({ text: `Marked ${texted === 1 ? "1 guest" : `${texted} guests`} as invited`, error: false });
          }}
        />
      ) : !viewOnly && (notSent > 0 || remindable.length > 0) ? (
        <Card>
          <Text variant="subhead" style={{ fontWeight: "600" }}>
            {notSent > 0
              ? `${notSent === 1 ? "1 guest hasn't" : `${notSent} guests haven't`} been sent the invitation`
              : `${remindable.length === 1 ? "1 guest hasn't" : `${remindable.length} guests haven't`} replied yet`}
          </Text>
          {notSent === 0 ? (
            <Text variant="footnote" tone="secondary">
              Each guest gets at most one a day.
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
            {uninvited.length > 0 ? (
              <Button
                title="Send invitations"
                icon="send"
                size="small"
                loading={busy === "invite"}
                onPress={() =>
                  sendSetup
                    ? openComposer(event.id, "invitation", uninvited.map((g) => g.id))
                    : sendInvites()
                }
              />
            ) : null}
            {textable.length > 0 ? (
              <Button
                title={`Text ${textable.length}`}
                icon="message"
                size="small"
                variant={uninvited.length > 0 ? "secondary" : "primary"}
                onPress={() => {
                  setMessage(null);
                  setTexting(textable);
                }}
              />
            ) : null}
            {remindable.length > 0 ? (
              <Button
                title={`Remind ${remindable.length}`}
                icon="bell"
                size="small"
                variant={uninvited.length > 0 || textable.length > 0 ? "secondary" : "primary"}
                onPress={() => {
                  setMessage(null);
                  if (sendSetup) openComposer(event.id, "reminder", remindable.map((g) => g.id));
                  else setReminderNote(DEFAULT_REMINDER_NOTE);
                }}
              />
            ) : null}
          </View>
          {reminderNote !== null && remindable.length > 0 ? (
            <View style={{ gap: spacing.md }}>
              <Divider />
              <Text variant="headline">Remind everyone who hasn&apos;t replied</Text>
              <Text variant="footnote" tone="secondary">
                {remindable.length === 1 ? "1 guest gets" : `${remindable.length} guests get`} the invitation again, with your
                note.{data.replyToEmail ? ` Replies go to ${data.replyToEmail}.` : ""}
              </Text>
              <Field
                label="Note"
                value={reminderNote}
                onChangeText={setReminderNote}
                multiline
                maxLength={MAX_REMINDER_NOTE_LENGTH}
              />
              {unremindable > 0 ? (
                <Text variant="footnote" tone="tertiary">
                  {unremindable === 1 ? "1 more has" : `${unremindable} more have`} no email address. Text them their link
                  instead.
                </Text>
              ) : null}
              {remindStopped > 0 ? (
                <Text variant="footnote" tone="tertiary">
                  {stoppedNotice(remindStopped)}
                </Text>
              ) : null}
              <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end", flexWrap: "wrap" }}>
                <Button title="Cancel" size="small" variant="ghost" disabled={busy === "remind"} onPress={() => setReminderNote(null)} />
                <Button
                  title={`Send ${remindable.length === 1 ? "1 reminder" : `${remindable.length} reminders`}`}
                  icon="send"
                  size="small"
                  loading={busy === "remind"}
                  onPress={() => sendReminders(reminderNote)}
                />
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}

      {addFirst && !viewOnly ? addSection : null}
      {addFirst && !viewOnly ? followedPicker : null}

      {noticeByAdd ? null : notice}

      <JoinRequests data={data} viewOnly={viewOnly} />
      <EmailChangeRequests data={data} viewOnly={viewOnly} />

      <View style={{ gap: spacing.md }}>
        {/* The heading keeps its line. Select is the one button beside it;
            the rest are in the "…" menu, as on the website. */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <Text variant="title" style={{ fontSize: 20, flex: 1 }} accessibilityRole="header" numberOfLines={1}>
            Guest list
          </Text>
          {guests.length > 0 && !viewOnly ? (
            <Button
              title={selecting ? "Done" : "Select"}
              size="small"
              variant={selecting ? "primary" : "ghost"}
              onPress={() => {
                setSelecting(!selecting);
                setSelected(new Set());
              }}
            />
          ) : null}
          {guests.length > 0 ? (
            <HeaderMenu
              size="small"
              accessibilityLabel="More guest list actions"
              title="Guest list"
              choices={[
                ...(viewOnly
                  ? []
                  : [{ label: "Save as a group", icon: "people" as const, onPress: () => setGroupDraft(filteringTag?.name ?? event.title) }]),
                {
                  label: "Share CSV",
                  icon: "share" as const,
                  onPress: () => Share.share({ message: guestListCsv(data), title: "guest-list.csv" }),
                },
              ]}
            />
          ) : null}
        </View>
        {groupDraft !== null ? (
          <Card>
            <Text variant="headline">{groupForChosen ? "Save to a new group" : "Save as a group"}</Text>
            <Text variant="footnote" tone="secondary">
              {groupForChosen
                ? selectedGuests.length === 1
                  ? "This guest will be saved as a Group under your Events tab, so you can easily invite them to a future event."
                  : `These ${selectedGuests.length} guests will be saved as a Group under your Events tab, so you can easily invite them to a future event.`
                : filteringTag
                ? `Invite the ${tagged.length === 1 ? "1 guest" : `${tagged.length} guests`} tagged ${filteringTag.name} together next time.`
                : `Invite these ${guests.length === 1 ? "1 guest" : `${guests.length} guests`} together next time.`}
            </Text>
            <Field label="Group name" value={groupDraft} onChangeText={setGroupDraft} maxLength={80} autoFocus />
            <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end" }}>
              <Button
                title="Cancel"
                size="small"
                variant="ghost"
                onPress={() => {
                  setGroupDraft(null);
                  setGroupForChosen(false);
                }}
              />
              <Button
                title={groupForChosen ? "Add" : "Save group"}
                size="small"
                loading={busy === "group-save" || busy === "group-add"}
                disabled={!groupDraft.trim()}
                onPress={saveAsGroup}
              />
            </View>
          </Card>
        ) : null}
        {guests.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["all", "yes", "maybe", ...(summary.waitlist > 0 ? ["waitlist"] : []), "no", "pending"] as Filter[]).map((value) => (
              <Chip
                key={value}
                label={`${value === "all" ? "All" : RSVP_LABELS[value]} (${value === "all" ? tagged.length : value === "declined" ? 0 : summary[value]})`}
                selected={filter === value}
                onPress={() => {
                  setFilter(value);
                  setSeen("all");
                }}
              />
            ))}
          </View>
        ) : null}
        {filter === "pending" && seenTotal > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["all", ...SEEN_STATES.filter((state) => seenCounts[state] > 0 || seen === state)] as const).map((value) => (
              <Chip
                key={value}
                label={value === "all" ? `Everyone (${summary.pending})` : `${SEEN_LABELS[value]} (${seenCounts[value]})`}
                selected={seen === value}
                onPress={() => setSeen(value)}
              />
            ))}
          </View>
        ) : null}
        {guests.length > 0 && tags.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" }}>
            <Button
              title={tagFilterOptions(tags, guests).find((o) => o.value === tagFilter)?.label ?? "All tags"}
              icon="tag"
              size="small"
              variant={tagFilter === ALL_TAGS ? "secondary" : "primary"}
              accessibilityLabel="Tag"
              onPress={() => setChoosing("tag")}
            />
            {viewOnly ? null : (
              <Button title="Edit tags" size="small" variant="ghost" onPress={() => setManagingTags(!managingTags)} />
            )}
          </View>
        ) : null}
        {managingTags && !viewOnly && tags.length > 0 ? (
          <ManageTags
            tags={tags}
            guests={guests}
            onRename={(tagId, name) => run("guestTags.renameGuestTag", event.id, tagId, name)}
            onDelete={(tagId) => run("guestTags.deleteGuestTag", event.id, tagId)}
            onClose={() => setManagingTags(false)}
          />
        ) : null}
        {selecting ? (
          <SelectionCard
            tags={tags}
            shown={shown}
            everyone={guests}
            selected={selectedGuests}
            busy={busy === "tag" || busy === "family"}
            onSelectAll={() => setSelected(new Set(shown.map((g) => g.id)))}
            onClear={() => setSelected(new Set())}
            onCombine={() => setCombining(true)}
            onTakeOut={confirmTakeOut}
            onAddToGroup={() => setChoosing("addTo")}
            onEmail={
              sendSetup
                ? () => {
                    // Opens as an invitation. The host can pick another kind in the composer.
                    openComposer(event.id, "invitation", selectedGuests.map((g) => g.id));
                    setSelecting(false);
                    setSelected(new Set());
                  }
                : undefined
            }
            onTag={(name) =>
              attempt(
                "tag",
                () => run<{ tag: GuestTag }>("guestTags.tagGuests", event.id, [...selected], name),
                (r) => `Tagged ${selected.size === 1 ? "1 guest" : `${selected.size} guests`} ${r.tag?.name ?? name}`,
              )
            }
            onUntag={(tag) =>
              attempt(
                "tag",
                () => run("guestTags.untagGuests", event.id, [...selected], tag.id),
                () => `Took ${tag.name} off ${selected.size === 1 ? "1 guest" : `${selected.size} guests`}`,
              )
            }
          />
        ) : null}
        {guests.length === 0 ? (
          <View style={{ gap: 2 }}>
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              No guests yet
            </Text>
            {viewOnly ? null : (
              <Text variant="footnote" tone="tertiary">
                Add guests above, or share the event link.
              </Text>
            )}
          </View>
        ) : shown.length === 0 ? (
          <Text variant="footnote" tone="tertiary">
            No guests here yet.
          </Text>
        ) : (
          <View style={[styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {/* A family's people sit together under the family's name (src/lib/households.ts). */}
            {familiesTogether(shown).map((guest, index, ordered) => (
              <View key={guest.id}>
                {index > 0 ? <Divider inset={64} /> : null}
                {startsFamily(guest, index, ordered, guests) ? (
                  <Text variant="footnote" tone="secondary" style={[styles.familyName, { backgroundColor: theme.surfaceAlt }]}>
                    {householdName(familyOf(guest, guests))}
                  </Text>
                ) : null}
                <GuestRow
                  data={data}
                  guest={guest}
                  everyoneGives={everyoneGives}
                  onEdit={openGuest ? () => openGuest(guest.id) : undefined}
                  selecting={selecting}
                  selected={selected.has(guest.id)}
                  onSelect={() =>
                    setSelected((current) => {
                      const next = new Set(current);
                      if (next.has(guest.id)) next.delete(guest.id);
                      else next.add(guest.id);
                      return next;
                    })
                  }
                />
              </View>
            ))}
          </View>
        )}
        {!viewOnly && withoutEmail > 0 ? (
          <Text variant="footnote" tone="tertiary">
            {withoutEmail === 1 ? "1 guest has" : `${withoutEmail} guests have`} no email address. To invite them, tap their
            name and use Share link.
          </Text>
        ) : null}
      </View>

      {addFirst || viewOnly ? null : addSection}
      {addFirst || viewOnly ? null : followedPicker}
      {noticeByAdd ? notice : null}

      <ChoiceSheet
        visible={choosing === "tag"}
        onClose={() => setChoosing(null)}
        title="Show guests tagged"
        choices={tagFilterOptions(tags, guests).map((option) => ({
          key: option.value,
          label: option.label,
          selected: option.value === tagFilter,
          onPress: () => setTagFilter(option.value),
        }))}
      />
      <ChoiceSheet visible={choosing === "group"} onClose={() => setChoosing(null)} title="Invite a group" choices={groupChoices} />
      <ChoiceSheet
        visible={choosing === "addTo"}
        onClose={() => setChoosing(null)}
        title="Save to a group"
        message={
          selectedGuests.length === 1
            ? "This guest will be saved as a Group under your Events tab, so you can easily invite them to a future event."
            : `These ${selectedGuests.length} guests will be saved as a Group under your Events tab, so you can easily invite them to a future event.`
        }
        choices={addToGroupChoices}
      />
      <ChoiceSheet
        visible={choosing === "copy"}
        onClose={() => setChoosing(null)}
        title="Copy guests from another event"
        choices={copyChoices}
      />
      <CombineSheet
        visible={combining}
        guests={selectedGuests}
        everyone={data.guests}
        onClose={() => setCombining(false)}
        onCombine={async () => {
          await run("events.combineGuests", event.id, selectedGuests.map((g) => g.id));
          setCombining(false);
          setSelected(new Set());
          setSelecting(false);
          setMessage({ text: "Made a family", error: false });
        }}
      />
      {contacts.sheet}
    </View>
  );
}

/**
 * While the host is choosing guests: how many are chosen, adding or taking
 * off a tag for all of them at once, and combining them into one family
 * invitation. The website's SelectionBar.
 */
function SelectionCard({
  tags,
  shown,
  everyone,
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
  /** Every guest, to tell who's in a family. */
  everyone: EventGuest[];
  selected: EventGuest[];
  busy: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  /** Opens the sheet that combines the chosen guests into one family. */
  onCombine: () => void;
  /** Asks, then takes the chosen guests who are in a family out of it. */
  onTakeOut: () => void;
  /** Opens the sheet that puts the chosen guests in a group. */
  onAddToGroup: () => void;
  /** Opens the composer for the chosen guests. Left out when the website has no composer. */
  onEmail?: () => void;
  onTag: (name: string) => void;
  onUntag: (tag: GuestTag) => void;
}) {
  const count = selected.length;
  const removable = tagsOnGuests(selected, tags);
  const allShownSelected = shown.length > 0 && shown.every((g) => selected.some((s) => s.id === g.id));
  const inAFamily = selected.some((g) => inFamily(g, everyone));
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
        <Text variant="subhead" style={{ fontWeight: "600", flex: 1 }} accessibilityLiveRegion="polite">
          {count === 0 ? "Tap guests to choose them" : count === 1 ? "1 selected" : `${count} selected`}
        </Text>
        <Button
          title={allShownSelected ? "Clear" : `Select all ${shown.length}`}
          size="small"
          variant="ghost"
          onPress={allShownSelected ? onClear : onSelectAll}
        />
        {count > 0 && !busy ? (
          // Less-used and destructive actions wait in a menu so "Make a family" doesn't sit next to groups.
          <HeaderMenu
            size="small"
            accessibilityLabel="More for the selected guests"
            title={count === 1 ? "1 selected" : `${count} selected`}
            choices={[
              { label: "Save to a group", icon: "personAdd", onPress: onAddToGroup },
              ...(inAFamily ? [{ label: "Take out of family", icon: "personRemove" as const, destructive: true, onPress: onTakeOut }] : []),
            ]}
          />
        ) : null}
      </View>
      {count > 0 ? (
        <>
          <TagPicker tags={tags} onPick={onTag} disabled={busy} />
          {removable.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {removable.map((tag) => (
                <Chip
                  key={tag.id}
                  label={`Remove ${tag.name} (${tag.count})`}
                  icon="close"
                  selected={false}
                  onPress={() => onUntag(tag)}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
      <Button
        title="Make a family"
        icon="home"
        size="small"
        variant="secondary"
        disabled={count < 2 || busy}
        onPress={onCombine}
      />
      {onEmail ? (
        <Button
          title={count === 0 ? "Email" : `Email ${count}`}
          icon="send"
          size="small"
          disabled={count === 0 || busy}
          onPress={onEmail}
        />
      ) : null}
    </Card>
  );
}

function Stat({ label, value, detail }: { label: string; value: number; detail?: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text variant="caption" tone="tertiary">
        {label}
      </Text>
      <Text variant="title" style={{ fontSize: 22 }}>
        {value}
      </Text>
      {detail ? (
        <Text variant="caption" tone="tertiary">
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Whether `guest` is the first of their family in the list shown, so the
 * family's name goes above them. Only for a family of two or more on the event.
 */
function startsFamily(guest: EventGuest, index: number, ordered: EventGuest[], all: EventGuest[]): boolean {
  if (!guest.household_id || familyOf(guest, all).length < 2) return false;
  return index === 0 || householdKey(ordered[index - 1]) !== householdKey(guest);
}

function GuestRow({
  data,
  guest,
  everyoneGives,
  onEdit,
  selecting = false,
  selected = false,
  onSelect,
}: {
  data: EventPageData;
  guest: EventGuest;
  everyoneGives: boolean;
  /** Left out for a co-host who can only view: the row doesn't open. */
  onEdit?: () => void;
  selecting?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const theme = useTheme();
  const guestTags = tagsOf(guest, data.tags ?? []);
  const coming = guest.rsvp_status === "yes" || guest.rsvp_status === "maybe";
  // Like the website, answers show only for guests who are or might be coming.
  // Each person is their own guest. Their family, when they're in one (src/lib/households.ts).
  const inFamily = Boolean(guest.household_id) && familyOf(guest, data.guests).length >= 2;
  const lines = coming ? answerLines(data.questions, storedAnswers(guest.answers)) : [];
  const signups = data.signupsByGuest?.[guest.id] ?? [];
  const opened = seenState(guest);
  const message = messageOf(guest);
  return (
    <Pressable
      accessibilityRole={selecting ? "checkbox" : onEdit ? "button" : undefined}
      accessibilityState={selecting ? { checked: selected } : undefined}
      accessibilityLabel={selecting ? `Select ${guest.name}` : onEdit ? `Edit ${guest.name}` : undefined}
      disabled={!selecting && !onEdit}
      onPress={() => {
        haptic();
        if (selecting) onSelect?.();
        else onEdit?.();
      }}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? theme.surfaceAlt : selected ? theme.tintSoft : "transparent" },
      ]}
    >
      {selecting ? <SelectBox selected={selected} /> : null}
      <View style={[styles.avatar, { backgroundColor: theme.tintSoft }]}>
        {inFamily ? (
          <Icon name="people" size={18} color={theme.tint} />
        ) : (
          <Text variant="footnote" tone="tint" style={{ fontWeight: "700" }}>
            {initials(guest.name)}
          </Text>
        )}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {/* Someone a guest added without a name: "Maria's guest", until someone gives one. */}
          <Text variant="subhead" tone={guest.unnamed ? "tertiary" : undefined} style={{ fontWeight: "600", fontStyle: guest.unnamed ? "italic" : "normal" }}>
            {guest.name}
          </Text>
          <Pill tone={STATUS_TONE[guest.rsvp_status]} label={RSVP_LABELS[guest.rsvp_status]} />
          {opened ? (
            <Pill
              label={opened === "bounced" && guest.email_stopped ? STOPPED_LABEL : SEEN_LABELS[opened]}
              tone={opened === "bounced" ? "danger" : "neutral"}
            />
          ) : null}
          {data.exchange && guest.in_exchange ? (
            <Pill
              label={
                everyoneGives
                  ? guest.wishlist_url
                    ? "Wishlist added"
                    : "No wishlist yet"
                  : `Gift exchange${guest.wishlist_url || guest.gift_ideas ? " · wishlist added" : ""}`
              }
            />
          ) : null}
          {guestTags.map((tag) => (
            <TagChip key={tag.id} name={tag.name} />
          ))}
        </View>
        {guest.is_kid ? (
          <Text variant="footnote" tone="secondary">
            Child
          </Text>
        ) : null}
        <Text variant="footnote" tone="tertiary" numberOfLines={1}>
          {emailLabel(guest)}
          {guest.phone ? ` · ${formatPhone(guest.phone)}` : ""}
          {guestPartyLimitNote(guest.max_party_size) ? ` · ${guestPartyLimitNote(guest.max_party_size)}` : ""}
          {" · "}
          {guest.added_by_guest ? "RSVPed from the event link" : sentLine(guest)}
        </Text>
        {lines.map((line) => (
          <Text key={line.label} variant="footnote" tone="secondary">
            <Text variant="footnote" style={{ fontWeight: "600" }}>
              {answerLabel(line.label)}
            </Text>{" "}
            {line.value}
          </Text>
        ))}
        {signups.length > 0 ? (
          <Text variant="footnote" tone="secondary">
            <Text variant="footnote" style={{ fontWeight: "600" }}>
              Signed up for:
            </Text>{" "}
            {signups.join(" · ")}
          </Text>
        ) : null}
        {message ? (
          // The message they left with their RSVP, or else their newest comment
          // (src/lib/guest-messages.ts), with a lock when only the hosts see it.
          <View style={styles.message} accessible accessibilityLabel={`${MESSAGE_SOURCE_LABELS[message.from]}: ${message.text}`}>
            <Icon name={message.from === "note" ? "lock" : "chat"} size={12} color={theme.textTertiary} />
            <Text variant="footnote" tone="secondary" style={styles.messageText}>
              “{message.text}”
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  message: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  messageText: { flex: 1, fontStyle: "italic" },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  stat: {
    flexGrow: 1,
    flexBasis: "45%",
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  list: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  row: { flexDirection: "row", gap: spacing.md, padding: spacing.md, alignItems: "flex-start" },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  familyName: { fontWeight: "600", paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
});
