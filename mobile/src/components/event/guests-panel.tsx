// An event's guest list for its hosts: RSVP counts, adding guests, sending
// invitations and reminders, and each guest's details. The website's
// EventGuestManager (src/components/event-guest-manager.tsx), in its words,
// running the same server actions.

import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Alert, Linking, Platform, Pressable, Share, StyleSheet, View } from "react-native";

import { canEditEvent, pageRole } from "@shared/event-host-roles";
import type { EventPageData } from "@shared/events-page-types";
import {
  exchangeKind,
  isEmail,
  MAX_PARTY_CHOICE,
  MAX_PARTY_SIZE_LIMIT,
  parseGuestList,
  partyLimitText,
  peopleCount,
  RSVP_LABELS,
  summarizeRsvps,
  type EventGuest,
  type ParsedGuest,
  type RsvpStatus,
} from "@shared/events";
import { filledGuestRows, readGuestRows } from "@shared/guest-input";
import { canEmail, emailLabel } from "@shared/guest-emails";
import { partyLimitFor, spotsLeft as spotsLeftFor } from "@shared/event-rsvp-rules";
import { memberCountLabel } from "@shared/groups";
import { answerLabel, answerLines, mealCounts, storedAnswers } from "@shared/rsvp-questions";
import { cleanPhone, formatPhone, MAX_PHONE_LENGTH, smsLink, textInviteMessage, textQueue } from "@shared/text-invites";
import {
  DEFAULT_REMINDER_NOTE,
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  MAX_REMINDER_NOTE_LENGTH,
  remindableGuests,
  unremindableGuests,
} from "@shared/event-updates";
import { SEEN_LABELS, seenState, type SeenState } from "@shared/guest-opens";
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
import { CAN_PICK_CONTACTS, useContactPicker } from "@/components/contact-picker";
import { InviteFollowed } from "@/components/event/invite-followed";
import { GuestTagsEditor, ManageTags, SelectBox, TagChip, TagPicker } from "@/components/event/guest-tags";
import { JoinRequests } from "@/components/event/join-requests";
import { TextInvitesCard } from "@/components/event/text-invites-card";
import { Icon } from "@/components/icon";
import { Button, Card, Chip, Divider, Field, haptic, IconButton, Pill, Stepper, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { initials } from "@/lib/format";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";

type Filter = "all" | RsvpStatus;

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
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
  const coming = (g: EventGuest) => g.rsvp_status === "yes" || g.rsvp_status === "maybe";
  const rows = [
    [
      "Name",
      "Email",
      "RSVP",
      "People",
      ...(askKids ? ["Kids"] : []),
      ...(hasExchange ? ["Gift exchange"] : []),
      ...(signups ? ["Signed up for"] : []),
      ...(tags.length > 0 ? ["Tags"] : []),
      ...questions.map((q) => q.label),
      "Note",
      "Invited",
      "Opened",
      "Last opened",
    ],
    ...guests.map((g) => [
      g.name,
      g.email ?? (g.email_hidden ? "Private" : null),
      RSVP_LABELS[g.rsvp_status],
      coming(g) ? g.party_size : "",
      ...(askKids ? [coming(g) ? g.kids_count : ""] : []),
      ...(hasExchange ? [g.in_exchange ? "In" : ""] : []),
      ...(signups ? [(signups[g.id] ?? []).join("; ")] : []),
      ...(tags.length > 0 ? [tagsCsvCell(g, tags)] : []),
      ...questions.map((q) => {
        const answer = storedAnswers(g.answers)[q.id];
        return Array.isArray(answer) ? answer.filter(Boolean).join("; ") : (answer ?? "");
      }),
      g.rsvp_note,
      g.invited_at ? new Date(g.invited_at).toISOString().slice(0, 10) : "",
      g.first_opened_at ? new Date(g.first_opened_at).toISOString().slice(0, 10) : "",
      g.last_opened_at ? new Date(g.last_opened_at).toISOString().slice(0, 10) : "",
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
  // The add guests form: a name and an optional email on each row, like the
  // website's GuestRowsForm (src/components/guest-rows-form.tsx).
  const nextRowId = useRef(1);
  // A row filled from the phone's contacts also keeps the contact's phone
  // number, for texting the guest their link. It isn't typed in here.
  const [rows, setRows] = useState<{ id: number; name: string; email: string; phone?: string | null }[]>(() => [
    { id: 0, name: "", email: "" },
  ]);
  const [invalid, setInvalid] = useState<{ id: number; field: "name" | "email"; text: string } | null>(null);
  // The row the host just added, to type in next.
  const [focusRowId, setFocusRowId] = useState<number | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  // `from` is the action it came from, so a notice about adding guests can
  // show next to the add card when that sits below the list.
  const [message, setMessage] = useState<{ text: string; error: boolean; from?: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  // The name for "Save as a group", while it's being typed.
  const [groupDraft, setGroupDraft] = useState<string | null>(null);
  const [pickingFollowed, setPickingFollowed] = useState(false);
  // Which list of choices is open: the host's groups, or their other events.
  const [choosing, setChoosing] = useState<"group" | "copy" | "tag" | null>(null);
  // The guests "Text invitations" walks through, taken when it started.
  const [texting, setTexting] = useState<EventGuest[] | null>(null);
  // Whether the list was empty when the screen opened (see addFirst below).
  const [startedEmpty] = useState(guests.length === 0);
  // Open from the start on a new event, so it stays open as guests are added.
  const [addOpen, setAddOpen] = useState(startedEmpty);
  const [copyOpen, setCopyOpen] = useState(false);
  // Builds of the website before it sent these get none.
  const followedPeople = data.followedPeople ?? [];

  // When the panel opened, for "at most one reminder a day".
  const [now] = useState(() => Date.now());
  // Matches sendEventInvites: guests who already replied, including people
  // who added themselves from the event link, don't need the invitation. A
  // guest whose email is private still gets it (src/lib/guest-emails.ts).
  const uninvited = guests.filter((g) => canEmail(g) && !g.invited_at && g.rsvp_status === "pending");
  // Matches sendEventReminders (src/lib/event-updates.ts).
  const remindable = remindableGuests(guests, now, canEmail);
  const unremindable = unremindableGuests(guests, canEmail).length;
  const withoutEmail = guests.filter((g) => !canEmail(g)).length;
  const textable = textQueue(guests);
  // Everyone not sent the invitation yet, by email or by text.
  const notSent = guests.filter((g) => !g.invited_at && g.rsvp_status === "pending" && (canEmail(g) || g.phone)).length;
  // Who opened their link, among the guests the tag filter shows.
  const seenCounts = { opened: 0, not_opened: 0 };
  for (const g of tagged) {
    const state = seenState(g);
    if (state) seenCounts[state] += 1;
  }
  const shown = (filter === "all" ? tagged : tagged.filter((g) => g.rsvp_status === filter)).filter(
    (g) => filter !== "pending" || seen === "all" || seenState(g) === seen
  );
  const selectedGuests = guests.filter((g) => selected.has(g.id));
  const pastePreview = useMemo(() => parseGuestList(pasted), [pasted]);
  const meals = mealCounts(
    data.questions,
    guests.map((g) => ({ rsvp_status: g.rsvp_status, answers: storedAnswers(g.answers) }))
  );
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
        if (from === "rows") setRows([{ id: nextRowId.current++, name: "", email: "" }]);
        else {
          setPasted("");
          setPasting(false);
        }
        return addedText(r.added, r.alreadyListed);
      }
    );
  }

  function changeRow(id: number, field: "name" | "email", value: string) {
    setRows((current) =>
      current.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, [field]: value };
        // A row emptied out is a new guest, so the contact's number goes with it.
        return next.name.trim() || next.email.trim() ? next : { ...next, phone: null };
      }),
    );
    if (invalid?.id === id && invalid.field === field) setInvalid(null);
  }

  function addRow() {
    const id = nextRowId.current++;
    setRows((current) => [...current, { id, name: "", email: "" }]);
    setFocusRowId(id);
  }

  function removeRow(id: number) {
    setRows((current) => current.filter((row) => row.id !== id));
    if (invalid?.id === id) setInvalid(null);
  }

  /** Puts a contact in the first empty row, or a new row, for the host to check and add. */
  function fillRow(name: string, email: string, phone: string | null) {
    setPasting(false);
    setInvalid(null);
    setMessage(null);
    setRows((current) => {
      const empty = current.find((row) => !row.name.trim() && !row.email.trim());
      if (empty) return current.map((row) => (row.id === empty.id ? { ...row, name, email, phone } : row));
      return [...current, { id: nextRowId.current++, name, email, phone }];
    });
  }

  const contacts = useContactPicker(fillRow, (text) => setMessage({ text, error: true, from: "add" }));

  function addRows() {
    const result = readGuestRows(rows);
    if (result.guests === null) {
      haptic("warning");
      setInvalid({ id: rows[result.row].id, field: result.field, text: result.error });
      return;
    }
    setInvalid(null);
    // readGuestRows keeps the filled rows in order, so each guest lines up
    // with its row, and the row's number from contacts goes along.
    const filled = rows.filter((row) => row.name.trim() || row.email.trim());
    add(
      result.guests.map((guest, index) => (filled[index]?.phone ? { ...guest, phone: filled[index].phone } : guest)),
      "rows",
    );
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

  function saveAsGroup() {
    const groupName = groupDraft?.trim() ?? "";
    if (!groupName) return;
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
              if (!addOpen) setFocusRowId(rows[0]?.id ?? null);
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
              setFocusRowId(null);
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
              {rows.map((row, index) => {
                // The first row has the fields' labels. Each row after it has a
                // heading with a button that takes it away.
                const first = index === 0;
                const errorFor = (field: "name" | "email") =>
                  invalid?.id === row.id && invalid.field === field ? invalid.text : null;
                return (
                  <View key={row.id} style={{ gap: spacing.sm }}>
                    {first ? null : (
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                        <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                          Guest {index + 1}
                        </Text>
                        <IconButton
                          icon="close"
                          size={18}
                          accessibilityLabel={`Remove guest ${index + 1}`}
                          onPress={() => removeRow(row.id)}
                        />
                      </View>
                    )}
                    <Field
                      label={first ? "Name" : undefined}
                      placeholder={first ? undefined : "Name"}
                      accessibilityLabel={first ? undefined : `Guest ${index + 1} name`}
                      value={row.name}
                      onChangeText={(value) => changeRow(row.id, "name", value)}
                      error={errorFor("name")}
                      autoFocus={row.id === focusRowId}
                      autoCapitalize="words"
                      textContentType="name"
                    />
                    <Field
                      label={first ? "Email (optional)" : undefined}
                      placeholder={first ? undefined : "Email (optional)"}
                      accessibilityLabel={first ? undefined : `Guest ${index + 1} email`}
                      value={row.email}
                      onChangeText={(value) => changeRow(row.id, "email", value)}
                      error={errorFor("email")}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      textContentType="emailAddress"
                      returnKeyType="done"
                      onSubmitEditing={addRows}
                    />
                    {row.phone ? (
                      <Text variant="footnote" tone="tertiary">
                        Phone: {formatPhone(row.phone)}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                <Button title="Add another guest" icon="add" size="small" variant="secondary" disabled={busy === "add"} onPress={addRow} />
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
              </View>
              <Button
                title={filledGuestRows(rows) > 1 ? `Add ${filledGuestRows(rows)} guests` : "Add"}
                icon="personAdd"
                size="medium"
                loading={busy === "add"}
                onPress={addRows}
              />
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
              event.ask_kids && kidsComing > 0 ? `, ${kidsComing} ${kidsComing === 1 ? "kid" : "kids"}` : ""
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
      {meals.map(({ question, counts, unanswered }) => (
        <Card key={question.id}>
          <Text variant="subhead" style={{ fontWeight: "600" }}>
            {question.label}, for everyone going
          </Text>
          <Text variant="footnote" tone="secondary">
            {counts.map((c) => `${c.option}: ${c.count}`).join(" · ")}
            {unanswered > 0 ? ` · ${unanswered === 1 ? "1 RSVP" : `${unanswered} RSVPs`} without an answer` : ""}
          </Text>
        </Card>
      ))}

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
              <Button title="Send invitations" icon="send" size="small" loading={busy === "invite"} onPress={sendInvites} />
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
                  setReminderNote(DEFAULT_REMINDER_NOTE);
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

      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text variant="title" style={{ fontSize: 20 }}>
            Guest list
          </Text>
          {guests.length > 0 ? (
            <View style={{ flexDirection: "row", gap: 4 }}>
              {viewOnly ? null : (
                <Button
                  title={selecting ? "Done" : "Select"}
                  size="small"
                  variant="ghost"
                  onPress={() => {
                    setSelecting(!selecting);
                    setSelected(new Set());
                  }}
                />
              )}
              {viewOnly ? null : (
                <Button title="Save as a group" size="small" variant="ghost" onPress={() => setGroupDraft(filteringTag?.name ?? event.title)} />
              )}
              <Button
                title="Share CSV"
                size="small"
                variant="ghost"
                onPress={() => Share.share({ message: guestListCsv(data), title: "guest-list.csv" })}
              />
            </View>
          ) : null}
        </View>
        {groupDraft !== null ? (
          <Card>
            <Text variant="headline">Save as a group</Text>
            <Text variant="footnote" tone="secondary">
              {filteringTag
                ? `Invite the ${tagged.length === 1 ? "1 guest" : `${tagged.length} guests`} tagged ${filteringTag.name} together next time.`
                : `Invite these ${guests.length === 1 ? "1 guest" : `${guests.length} guests`} together next time.`}
            </Text>
            <Field label="Group name" value={groupDraft} onChangeText={setGroupDraft} maxLength={80} autoFocus />
            <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end" }}>
              <Button title="Cancel" size="small" variant="ghost" onPress={() => setGroupDraft(null)} />
              <Button title="Save group" size="small" loading={busy === "group-save"} disabled={!groupDraft.trim()} onPress={saveAsGroup} />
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
        {filter === "pending" && seenCounts.opened + seenCounts.not_opened > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["all", "opened", "not_opened"] as const).map((value) => (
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
            selected={selectedGuests}
            busy={busy === "tag"}
            onSelectAll={() => setSelected(new Set(shown.map((g) => g.id)))}
            onClear={() => setSelected(new Set())}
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
            {shown.map((guest, index) => (
              <View key={guest.id}>
                {index > 0 ? <Divider inset={64} /> : null}
                {editingId === guest.id && !selecting ? (
                  <GuestEditor data={data} guest={guest} onClose={() => setEditingId(null)} />
                ) : (
                  <GuestRow
                    data={data}
                    guest={guest}
                    everyoneGives={everyoneGives}
                    onEdit={viewOnly ? undefined : () => setEditingId(guest.id)}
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
                )}
              </View>
            ))}
          </View>
        )}
        {!viewOnly && withoutEmail > 0 ? (
          <Text variant="footnote" tone="tertiary">
            {withoutEmail === 1 ? "1 guest has" : `${withoutEmail} guests have`} no email address. To invite them, text or copy
            their RSVP link from Edit.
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
        visible={choosing === "copy"}
        onClose={() => setChoosing(null)}
        title="Copy guests from another event"
        choices={copyChoices}
      />
      {contacts.sheet}
    </View>
  );
}

/**
 * While the host is choosing guests: how many are chosen, and adding or
 * taking off a tag for all of them at once. The website's SelectionBar.
 */
function SelectionCard({
  tags,
  shown,
  selected,
  busy,
  onSelectAll,
  onClear,
  onTag,
  onUntag,
}: {
  tags: GuestTag[];
  shown: EventGuest[];
  selected: EventGuest[];
  busy: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  onTag: (name: string) => void;
  onUntag: (tag: GuestTag) => void;
}) {
  const count = selected.length;
  const removable = tagsOnGuests(selected, tags);
  const allShownSelected = shown.length > 0 && shown.every((g) => selected.some((s) => s.id === g.id));
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
        <Text variant="subhead" style={{ fontWeight: "600" }} accessibilityLiveRegion="polite">
          {count === 0 ? "Tap guests to choose them" : count === 1 ? "1 selected" : `${count} selected`}
        </Text>
        <Button
          title={allShownSelected ? "Clear" : `Select all ${shown.length}`}
          size="small"
          variant="ghost"
          onPress={allShownSelected ? onClear : onSelectAll}
        />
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
  // A waitlisted party shows its size too, so the host knows how many spots it needs.
  const showsParty = coming || guest.rsvp_status === "waitlist";
  // Like the website, answers show only for guests who are or might be coming.
  const lines = coming ? answerLines(data.questions, storedAnswers(guest.answers), guest.name) : [];
  const signups = data.signupsByGuest?.[guest.id] ?? [];
  const opened = seenState(guest);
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
        <Text variant="footnote" tone="tint" style={{ fontWeight: "700" }}>
          {initials(guest.name)}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <Text variant="subhead" style={{ fontWeight: "600" }}>
            {guest.name}
          </Text>
          <Pill
            tone={STATUS_TONE[guest.rsvp_status]}
            label={`${RSVP_LABELS[guest.rsvp_status]}${showsParty && guest.party_size > 1 ? ` · ${guest.party_size}` : ""}${
              data.event.ask_kids && coming && guest.kids_count > 0 ? ` (${guest.kids_count} ${guest.kids_count === 1 ? "kid" : "kids"})` : ""
            }`}
          />
          {opened ? <Pill label={SEEN_LABELS[opened]} /> : null}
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
        <Text variant="footnote" tone="tertiary" numberOfLines={1}>
          {emailLabel(guest)}
          {guest.phone ? ` · ${formatPhone(guest.phone)}` : ""}
          {guest.max_party_size
            ? guest.max_party_size >= MAX_PARTY_SIZE_LIMIT
              ? " · No party limit"
              : ` · Can RSVP for ${peopleCount(guest.max_party_size)}`
            : ""}
          {" · "}
          {guest.added_by_guest
            ? "RSVPed from the event link"
            : guest.invited_at
              ? `Invited ${formatShortDate(guest.invited_at)}${guest.reminded_at ? `, reminded ${formatShortDate(guest.reminded_at)}` : ""}`
              : "Not sent yet"}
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
        {guest.rsvp_note ? (
          <Text variant="footnote" tone="secondary" style={{ fontStyle: "italic" }}>
            “{guest.rsvp_note}”
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * Follow, for a guest with a Regibee account this host may be shown: the
 * website's GuestFollowButton (src/components/follow-button.tsx). It's in the
 * guest's details, since the whole row is already one button.
 */
function GuestFollow({ guest, follow }: { guest: EventGuest; follow: NonNullable<EventGuest["follow"]> }) {
  const { run } = useRunEventAction();
  const [state, setState] = useState(follow.state);
  const [busy, setBusy] = useState(false);

  async function go(action: string, next: typeof state) {
    setBusy(true);
    try {
      await run(action, follow.publicId);
      haptic("success");
      setState(next);
    } catch (e) {
      Alert.alert("That didn't work", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (state === "approved") {
    return (
      <Text variant="footnote" tone="secondary">
        {follow.followsYou ? "You follow each other." : `You follow ${guest.name}.`}
      </Text>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
      <Button
        size="small"
        variant="secondary"
        loading={busy}
        title={state === "pending" ? "Requested" : follow.followsYou ? "Follow back" : "Follow"}
        accessibilityLabel={`${state === "pending" ? "Requested" : follow.followsYou ? "Follow back" : "Follow"} ${guest.name}`}
        onPress={() => {
          if (state === "none") go("follows.requestFollow", "pending");
          else
            Alert.alert(`Withdraw your request to follow ${guest.name}?`, undefined, [
              { text: "Keep it", style: "cancel" },
              { text: "Withdraw", style: "destructive", onPress: () => go("follows.cancelFollow", "none") },
            ]);
        }}
      />
      <Text variant="footnote" tone="tertiary" style={{ flexShrink: 1 }}>
        {state === "pending" ? `Waiting for ${guest.name} to approve.` : `${guest.name} approves every follower.`}
      </Text>
    </View>
  );
}

/** A guest's details, opened from their row: the website's guest dialog. */
function GuestEditor({ data, guest, onClose }: { data: EventPageData; guest: EventGuest; onClose: () => void }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const [name, setName] = useState(guest.name);
  const [email, setEmail] = useState(guest.email ?? "");
  const [phone, setPhone] = useState(guest.phone ?? "");
  const [rsvp, setRsvp] = useState<RsvpStatus>(guest.rsvp_status);
  const [party, setParty] = useState(Math.max(1, guest.party_size || 1));
  // How many people this guest can RSVP for: null uses the event's limit.
  const [ownLimit, setOwnLimit] = useState<number | null>(guest.max_party_size ?? null);
  const eventLimit = data.event.max_party_size || 1;
  const limit = partyLimitFor(eventLimit, ownLimit);
  const noLimit = ownLimit !== null && ownLimit >= MAX_PARTY_SIZE_LIMIT;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  // After "Text it" opened Messages for a guest not invited yet: ask whether it went.
  const [askTexted, setAskTexted] = useState(false);
  // "Message": an email to this guest alone, while it's being written.
  const [writing, setWriting] = useState(false);
  const [subject, setSubject] = useState(`About ${data.event.title}`.slice(0, MAX_MESSAGE_SUBJECT_LENGTH));
  const [body, setBody] = useState("");
  // The website offers up to the guest's limit, or what the guest already has when that's more.
  const maxParty = Math.max(limit, guest.party_size || 1);
  const link = `${SITE_URL}/e/${data.event.slug}?g=${encodeURIComponent(guest.token)}`;

  async function attempt(key: string, work: () => Promise<unknown>, after?: () => void) {
    setBusy(key);
    setError(null);
    try {
      await work();
      haptic("success");
      after?.();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  /**
   * Opens the phone's messaging app with the guest's own link in a text
   * (src/lib/text-invites.ts). Regibee sends nothing itself. The number in the
   * field fills in the recipient; with none, the host picks who to send it to.
   * Regibee can't tell whether the text went, so a guest not invited yet counts
   * as invited only once the host says they sent it, as on the website.
   */
  async function textIt() {
    const body = textInviteMessage({ eventTitle: data.event.title, hostName: data.event.hosted_by, url: link });
    // The number in the field, even before it's saved.
    const typed = cleanPhone(phone);
    const href = smsLink(typed && typed !== "invalid" ? typed : null, body, Platform.OS === "android" ? "android" : "ios");
    try {
      await Linking.openURL(href);
    } catch {
      setError("This phone can't send texts.");
      return;
    }
    if (!guest.invited_at) setAskTexted(true);
  }

  function sendMessage() {
    if (!body.trim()) {
      setError("Write your message.");
      return;
    }
    setSentNotice(null);
    attempt(
      "message",
      () =>
        run("eventMessages.sendEventMessage", data.event.id, {
          audience: "going",
          guestId: guest.id,
          subject,
          body,
        }),
      () => {
        setWriting(false);
        setBody("");
        setSentNotice(`Sent to ${guest.name}`);
      }
    );
  }

  function save() {
    if (!name.trim()) {
      setError("Add the guest's name.");
      return;
    }
    // An email from the guest's account is theirs to change, not the host's.
    if (!guest.from_account && email.trim() && !isEmail(email.trim())) {
      setError("That email address doesn't look right.");
      return;
    }
    if (cleanPhone(phone) === "invalid") {
      setError("That phone number doesn't look right.");
      return;
    }
    attempt(
      "save",
      async () => {
        if (
          name.trim() !== guest.name ||
          (!guest.from_account && (email.trim().toLowerCase() || null) !== guest.email) ||
          (phone.trim() || null) !== (guest.phone ?? null) ||
          ownLimit !== (guest.max_party_size ?? null)
        ) {
          await run("events.updateEventGuest", data.event.id, guest.id, {
            name: name.trim(),
            email: email.trim() || null,
            phone: phone.trim() || null,
            maxPartySize: ownLimit,
          });
        }
        // The number of people only counts for a guest who is, might be or wants to be coming.
        if (
          rsvp !== guest.rsvp_status ||
          ((rsvp === "yes" || rsvp === "maybe" || rsvp === "waitlist") && party !== guest.party_size)
        ) {
          await run("events.setGuestRsvp", data.event.id, guest.id, rsvp, party);
        }
      },
      onClose
    );
  }

  return (
    <View style={[styles.editor, { backgroundColor: theme.surfaceAlt }]}>
      <Text variant="footnote" tone="tertiary">
        {guest.responded_at
          ? `Replied ${formatShortDate(guest.responded_at)}`
          : guest.invited_at
            ? `Invited ${formatShortDate(guest.invited_at)}, no reply yet`
            : "Not invited yet"}
        {!guest.responded_at && guest.first_opened_at
          ? `. Opened ${formatShortDate(guest.first_opened_at)}${
              guest.last_opened_at && formatShortDate(guest.last_opened_at) !== formatShortDate(guest.first_opened_at)
                ? `, last ${formatShortDate(guest.last_opened_at)}`
                : ""
            }`
          : ""}
      </Text>
      {guest.follow ? <GuestFollow guest={guest} follow={guest.follow} /> : null}
      <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
      {guest.from_account ? (
        <View style={{ gap: 2 }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            Email
          </Text>
          <Text variant="callout" tone={guest.email ? undefined : "tertiary"}>
            {guest.email ?? "Private"}
          </Text>
          <Text variant="footnote" tone="tertiary">
            {guest.email_hidden
              ? "Private to them. Invitations still reach it."
              : "Only they can change it."}
          </Text>
        </View>
      ) : (
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      )}
      <Field
        label="Phone (optional)"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        maxLength={MAX_PHONE_LENGTH}
        hint="For texting them their link. Only hosts see it."
      />
      <View style={{ gap: spacing.sm }}>
        <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
          Can RSVP for
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Chip label={`${partyLimitText(eventLimit)} (event's limit)`} selected={ownLimit === null} onPress={() => setOwnLimit(null)} />
          {/* No limit saves the most one RSVP can count. When the event has
              none, the event's choice already says so. */}
          {eventLimit < MAX_PARTY_SIZE_LIMIT || guest.max_party_size === MAX_PARTY_SIZE_LIMIT ? (
            <Chip label="No limit" selected={noLimit} onPress={() => setOwnLimit(MAX_PARTY_SIZE_LIMIT)} />
          ) : null}
          <Chip
            label="Set a number"
            selected={ownLimit !== null && !noLimit}
            onPress={() => setOwnLimit(ownLimit !== null && !noLimit ? ownLimit : Math.min(eventLimit, MAX_PARTY_CHOICE))}
          />
        </View>
        {ownLimit !== null && !noLimit ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text variant="callout">{peopleCount(ownLimit)}</Text>
            {/* 1 to 9, or more for a limit saved before those were the choices. */}
            <Stepper value={ownLimit} onChange={setOwnLimit} min={1} max={Math.max(MAX_PARTY_CHOICE, guest.max_party_size ?? 0, ownLimit)} />
          </View>
        ) : null}
      </View>
      <View style={{ gap: spacing.sm }}>
        <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
          RSVP
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {/* A waitlisted guest shows as waiting. The host can move them to going. */}
          {(["yes", "maybe", "no", "pending", ...(guest.rsvp_status === "waitlist" ? ["waitlist"] : [])] as RsvpStatus[]).map((status) => (
            <Chip key={status} label={RSVP_LABELS[status]} selected={rsvp === status} onPress={() => setRsvp(status)} />
          ))}
        </View>
      </View>
      {(rsvp === "yes" || rsvp === "maybe" || rsvp === "waitlist") && maxParty > 1 ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            People
          </Text>
          <Stepper value={party} onChange={setParty} min={1} max={maxParty} />
        </View>
      ) : null}
      {guest.rsvp_note ? (
        <Text variant="footnote" tone="secondary">
          Their note: “{guest.rsvp_note}”
        </Text>
      ) : null}
      <GuestTagsEditor
        tags={data.tags ?? []}
        tagIds={guest.tag_ids ?? []}
        onAdd={async (tagName) =>
          (await run<{ tag: GuestTag }>("guestTags.tagGuests", data.event.id, [guest.id], tagName))?.tag
        }
        onRemove={(tagId) => run("guestTags.untagGuests", data.event.id, [guest.id], tagId)}
      />
      <View style={{ gap: spacing.sm }}>
        <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
          Their RSVP link
        </Text>
        <Text variant="caption" tone="tertiary" selectable>
          {link}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Button
            title="Copy link"
            icon="copy"
            size="small"
            variant="secondary"
            onPress={async () => {
              await Clipboard.setStringAsync(link);
              haptic("success");
              Alert.alert("Copied");
            }}
          />
          <Button title="Text it" icon="message" size="small" variant="secondary" onPress={textIt} />
          <Button title="Share" icon="share" size="small" variant="secondary" onPress={() => Share.share({ message: link })} />
          {canEmail(guest) ? (
            <Button
              title="Message"
              icon="chat"
              size="small"
              variant="secondary"
              onPress={() => {
                setSentNotice(null);
                setWriting(true);
              }}
            />
          ) : null}
          {canEmail(guest) ? (
            <Button
              title={guest.invited_at ? "Send invitation again" : "Send invitation"}
              icon="send"
              size="small"
              variant="secondary"
              loading={busy === "invite"}
              onPress={() => {
                setSentNotice(null);
                attempt(
                  "invite",
                  () => run("events.sendEventInvites", data.event.id, [guest.id]),
                  () => setSentNotice(`Sent the invitation to ${guest.name}`)
                );
              }}
            />
          ) : null}
        </View>
        {writing ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="footnote" tone="secondary">
              It&apos;s emailed to them, and shows on their own invitation link.
            </Text>
            <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={MAX_MESSAGE_SUBJECT_LENGTH} />
            <Field
              label="Message"
              value={body}
              onChangeText={setBody}
              multiline
              maxLength={MAX_MESSAGE_BODY_LENGTH}
              placeholder="Hope you can make it! Let me know if you can come."
            />
            <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <Button title="Cancel" size="small" variant="ghost" disabled={busy === "message"} onPress={() => setWriting(false)} />
              <Button title="Send" icon="send" size="small" loading={busy === "message"} onPress={sendMessage} />
            </View>
          </View>
        ) : null}
        {askTexted ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
            <Text variant="footnote" style={{ fontWeight: "600" }}>
              Did you send it?
            </Text>
            <Button
              title="Yes, mark as invited"
              size="small"
              loading={busy === "texted"}
              onPress={() =>
                attempt(
                  "texted",
                  () => run("events.markTextInvited", data.event.id, guest.id),
                  () => {
                    setAskTexted(false);
                    setSentNotice(`Marked ${guest.name} as invited`);
                  }
                )
              }
            />
            <Button title="No" size="small" variant="ghost" onPress={() => setAskTexted(false)} />
          </View>
        ) : null}
      </View>
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : sentNotice ? (
        <Text variant="footnote" tone="success" accessibilityLiveRegion="polite">
          {sentNotice}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end", flexWrap: "wrap" }}>
        <Button
          title="Remove guest"
          size="small"
          variant="danger"
          loading={busy === "remove"}
          onPress={() =>
            Alert.alert(`Remove ${guest.name}?`, undefined, [
              { text: "Keep", style: "cancel" },
              {
                text: "Remove",
                style: "destructive",
                onPress: () => attempt("remove", () => run("events.removeEventGuest", data.event.id, guest.id), onClose),
              },
            ])
          }
        />
        <Button title="Cancel" size="small" variant="ghost" onPress={onClose} />
        <Button title="Save" size="small" loading={busy === "save"} onPress={save} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
  editor: { padding: spacing.md, gap: spacing.md },
});
