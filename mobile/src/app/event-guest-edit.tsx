// A guest's form, opened with Edit in their details (src/app/event-guest.tsx):
// the website's GuestEditForm (src/components/guest-details-dialog.tsx), with
// the same fields, words and server actions.
//
// Everything saves together with Save in the header, and Save goes back to the
// details. Leaving with changes asks first. Tags save as they're changed, as
// on the website. The RSVP stays as it is until the host opens its row.
//
// A guest on their own sets how many people they can RSVP for, and becomes a
// family with Add person (FamilyCard). A family's name, order, people and
// limit are in its own form (event-family-edit.tsx).

import { router, Stack } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { ScrollViewContainer } from "react-native-reorderable-list";

import { INVITE_METHODS, readInviteMethod } from "@shared/event-sends";
import {
  guestPartyLimitOptions,
  hostRsvpChoices,
  isEmail,
  partyLimitText,
  RSVP_LABELS,
  type EventGuest,
  type RsvpStatus,
} from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import type { GuestTag } from "@shared/guest-tags";
import { cleanHouseholdName, defaultHouseholdName, familyOf, firstName } from "@shared/households";
import { setByHost, setByText } from "@shared/rsvp-changes";
import { cleanPhone, editedPhone, formatPhone, MAX_PHONE_LENGTH } from "@shared/text-invites";

import { ChoiceSheet } from "@/components/choice-sheet";
import { FamilyCard } from "@/components/event/family-card";
import { membersToSend, type MemberDraft } from "@/components/event/family-members";
import { STATUS_TONE } from "@/components/event/guest-row";
import { GuestScreen, shortDay } from "@/components/event/guest-screen";
import { GuestTagsEditor } from "@/components/event/guest-tags";
import { RsvpChange } from "@/components/event/rsvp-change";
import { HeaderMenu } from "@/components/header-menu";
import { KeyboardScrollView } from "@/components/keyboard";
import { Button, Field, haptic, Pill, Section, SwitchRow, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EventGuestEditScreen() {
  // Set while the guest is being removed, so the screen doesn't say they're gone.
  const [removing, setRemoving] = useState(false);
  return (
    <GuestScreen removing={removing}>
      {(data, guest) => <GuestForm key={guest.id} data={data} guest={guest} onRemoving={setRemoving} />}
    </GuestScreen>
  );
}

const METHOD_CHOICES = [{ id: null, label: "By email or text" }, ...INVITE_METHODS];

function GuestForm({
  data,
  guest,
  onRemoving,
}: {
  data: EventPageData;
  /** As last loaded. Saving reloads the page, so this follows. */
  guest: EventGuest;
  onRemoving: (removing: boolean) => void;
}) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const eventId = data.event.id;
  const [name, setName] = useState(guest.name);
  const [email, setEmail] = useState(guest.email ?? "");
  const [phone, setPhone] = useState(guest.phone ? formatPhone(guest.phone) : "");
  const [kid, setKid] = useState(Boolean(guest.is_kid));
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const [rsvp, setRsvp] = useState<RsvpStatus>(guest.rsvp_status);
  // How the host invites them: by email or text, or in person or by mail, so
  // sends skip them (@shared/event-sends). Only with a website that has the composer.
  const savedMethod = readInviteMethod(guest.invite_method) ?? null;
  const [method, setMethod] = useState(savedMethod);
  const [choosingMethod, setChoosingMethod] = useState(false);
  const onTheirOwn = !guest.household_id || familyOf(guest, data.guests).length < 2;
  // How many people this guest can RSVP for: null uses the event's limit.
  const [ownLimit, setOwnLimit] = useState<number | null>(guest.max_party_size ?? null);
  const [choosingLimit, setChoosingLimit] = useState(false);
  const eventLimit = data.event.max_party_size || 1;
  const [familyName, setFamilyName] = useState("");
  const [drafts, setDrafts] = useState<MemberDraft[]>([]);
  const typedMembers = membersToSend(drafts);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // An email from the guest's account is theirs to change, not the host's.
  const detailsChanged =
    name.trim() !== guest.name ||
    (!guest.from_account && (email.trim().toLowerCase() || null) !== guest.email) ||
    editedPhone(phone, guest.phone) !== (guest.phone ?? null) ||
    (onTheirOwn && ownLimit !== (guest.max_party_size ?? null)) ||
    kid !== Boolean(guest.is_kid);
  const rsvpChanged = rsvpOpen && rsvp !== guest.rsvp_status;
  const methodChanged = method !== savedMethod;
  const adding = onTheirOwn && typedMembers.length > 0;
  const changed = detailsChanged || rsvpChanged || methodChanged || adding;

  const first = firstName(guest.name);
  const replied = guest.rsvp_status !== "pending" && guest.responded_at;
  const setBy = setByHost(guest);
  const answeredBy = setBy ? setByText(setBy) : "Replied";
  const freesSignups = rsvp === "no" && guest.rsvp_status !== "no" && (data.signupsByGuest?.[guest.id]?.length ?? 0) > 0;

  const leave = useUnsavedChangesWarning(changed);

  async function save() {
    if (!name.trim()) return setError("Add the guest's name.");
    if (!guest.from_account && email.trim() && !isEmail(email.trim())) return setError("That email address doesn't look right.");
    if (cleanPhone(phone) === "invalid") return setError("That phone number doesn't look right.");
    const badEmail = typedMembers.find((m) => m.email && !isEmail(m.email));
    if (badEmail) return setError(`${badEmail.name}'s email doesn't look right.`);
    setBusy("save");
    setError(null);
    try {
      if (detailsChanged) {
        await run("events.updateEventGuest", eventId, guest.id, {
          name: name.trim(),
          email: email.trim() || null,
          phone: editedPhone(phone, guest.phone),
          maxPartySize: onTheirOwn ? ownLimit : (guest.max_party_size ?? null),
          kid,
        });
      }
      if (rsvpChanged) await run("events.setGuestRsvp", eventId, guest.id, rsvp);
      if (methodChanged) await run("eventSends.setGuestInviteMethod", eventId, guest.id, method);
      if (adding) {
        await run("events.addToFamily", eventId, guest.id, typedMembers.map(({ id: _id, ...person }) => person));
        const named = cleanHouseholdName(familyName);
        if (named) await run("events.updateFamily", eventId, guest.id, { name: named });
      }
      haptic("success");
      leave();
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("remove");
    setError(null);
    onRemoving(true);
    try {
      await run("events.removeEventGuest", eventId, guest.id);
      haptic("success");
      leave();
      // Past the details too: they're about someone who's gone.
      router.dismiss(2);
    } catch (e) {
      onRemoving(false);
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  function confirmRemove() {
    if (busy) return;
    Alert.alert(`Remove ${guest.name}?`, undefined, [
      { text: "Keep", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: remove },
    ]);
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: `Edit ${guest.name}`,
          // Removing a guest is rare, so it waits in the header's "…" menu
          // beside Save, as the website keeps it in its form's "…" menu.
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <HeaderMenu
                accessibilityLabel="More actions"
                title={guest.name}
                choices={[{ label: "Remove guest", icon: "personRemove", destructive: true, onPress: confirmRemove }]}
              />
              <Button title="Save" size="small" loading={busy === "save"} disabled={busy !== null || !changed} onPress={save} />
            </View>
          ),
        }}
      />
      <KeyboardScrollView
        // The family card's list needs this kind of scroll view (FamilyCard).
        ScrollViewComponent={ScrollViewContainer as never}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 80 })}
      >
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={100} />
          {guest.from_account ? (
            <View style={{ gap: 2 }}>
              <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                Email
              </Text>
              <Text variant="callout" tone={guest.email ? undefined : "tertiary"}>
                {guest.email ?? "Private"}
              </Text>
              <Text variant="footnote" tone="tertiary">
                {guest.email_hidden ? "Private to them. Invitations still reach it." : "Only they can change it."}
              </Text>
            </View>
          ) : (
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
            />
          )}
          <Field
            label="Phone (optional)"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            maxLength={MAX_PHONE_LENGTH}
            hint="Only hosts see it."
          />
          {data.event.ask_kids || guest.is_kid ? (
            <Section>
              <SwitchRow label="Child" value={kid} onValueChange={setKid} />
            </Section>
          ) : null}
        </View>

        <RsvpChange
          label="RSVP"
          spoken={`${RSVP_LABELS[guest.rsvp_status]}${replied ? `, ${answeredBy} ${shortDay(replied)}` : ""}`}
          summary={
            <>
              <View>
                <Pill tone={STATUS_TONE[guest.rsvp_status]} label={RSVP_LABELS[guest.rsvp_status]} />
              </View>
              {replied ? (
                <Text variant="footnote" tone="secondary">
                  {answeredBy} {shortDay(replied)}
                </Text>
              ) : null}
            </>
          }
          note={
            guest.rsvp_note ? (
              <Text variant="footnote" tone="secondary">
                Their note: “{guest.rsvp_note}”
              </Text>
            ) : null
          }
          open={rsvpOpen}
          onOpen={() => setRsvpOpen(true)}
          onKeep={() => {
            setRsvpOpen(false);
            setRsvp(guest.rsvp_status);
          }}
          value={rsvp}
          onChange={setRsvp}
          // A waitlisted guest shows as waiting. The host can move them to going.
          options={hostRsvpChoices(guest.rsvp_status)}
          hint={`${replied && !setBy ? `Replaces ${first}’s own answer. ` : ""}They aren’t emailed.${freesSignups ? " What they signed up for is freed." : ""}`}
        />

        {onTheirOwn ? (
          <FamilyCard
            people={[guest]}
            onReorder={() => {}}
            name={familyName}
            onNameChange={setFamilyName}
            defaultName={defaultHouseholdName([guest, ...typedMembers])}
            drafts={drafts}
            onDraftsChange={setDrafts}
            onTakeOut={() => {}}
            busy={busy !== null}
            footer={
              <ValueRow
                label="Max people per RSVP"
                value={ownLimit === null ? `${partyLimitText(eventLimit)} (event's limit)` : partyLimitText(ownLimit)}
                onPress={() => setChoosingLimit(true)}
              />
            }
          />
        ) : null}

        <GuestTagsEditor
          tags={data.tags ?? []}
          tagIds={guest.tag_ids ?? []}
          onAdd={async (tagName) => (await run<{ tag: GuestTag }>("guestTags.tagGuests", eventId, [guest.id], tagName))?.tag}
          onRemove={(tagId) => run("guestTags.untagGuests", eventId, [guest.id], tagId)}
        />

        {data.sendSetup ? (
          <ValueRow
            label="Invited"
            value={METHOD_CHOICES.find((m) => m.id === method)?.label ?? "By email or text"}
            onPress={() => setChoosingMethod(true)}
          />
        ) : null}
      </KeyboardScrollView>

      <ChoiceSheet
        visible={choosingLimit}
        onClose={() => setChoosingLimit(false)}
        title="Max people per RSVP"
        choices={guestPartyLimitOptions(eventLimit, guest.max_party_size).map((option) => ({
          key: String(option.limit),
          label: option.label,
          selected: option.limit === ownLimit,
          onPress: () => setOwnLimit(option.limit),
        }))}
      />
      <ChoiceSheet
        visible={choosingMethod}
        onClose={() => setChoosingMethod(false)}
        title="Invited"
        choices={METHOD_CHOICES.map((choice) => ({
          key: choice.id ?? "email",
          label: choice.label,
          selected: choice.id === method,
          onPress: () => setMethod(choice.id),
        }))}
      />
    </>
  );
}
