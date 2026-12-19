// A family's form, opened with Edit family in its details
// (src/app/event-guest.tsx): the website's FamilyEditForm
// (src/components/guest-details-dialog.tsx). It holds the family's name, its
// people in order, Add person, how many more it can add, and everyone's RSVP,
// which stays as it is until the host opens its row.
//
// Everything saves together with Save in the header, and Save goes back to the
// details. Taking someone out saves at once, after the card asks.

import { router, Stack } from "expo-router";
import { useState } from "react";
import { ScrollViewContainer } from "react-native-reorderable-list";

import { isRequest } from "@shared/event-rsvp-rules";
import { isEmail, MAX_PARTY_SIZE_LIMIT, RSVP_LABELS, type EventGuest, type RsvpStatus } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { answerCounts } from "@shared/guest-details";
import { cleanHouseholdName, defaultHouseholdName, familyLimitOptions, familyOf } from "@shared/households";

import { ChoiceSheet } from "@/components/choice-sheet";
import { FamilyCard } from "@/components/event/family-card";
import { membersToSend, type MemberDraft } from "@/components/event/family-members";
import { GuestScreen } from "@/components/event/guest-screen";
import { RsvpChange } from "@/components/event/rsvp-change";
import { KeyboardScrollView } from "@/components/keyboard";
import { Button, haptic, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

/** The answers a host can give everyone in a family at once, as on the website. */
const EVERYONE_CHOICES: RsvpStatus[] = ["yes", "maybe", "no", "pending"];

export default function EventFamilyEditScreen() {
  return <GuestScreen>{(data, guest) => <FamilyForm data={data} guest={guest} />}</GuestScreen>;
}

/** `guest` is anyone in the family: the one whose details were open. */
function FamilyForm({ data, guest }: { data: EventPageData; guest: EventGuest }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const eventId = data.event.id;
  const family = guest.household_id ? familyOf(guest, data.guests) : [guest];
  const savedOrder = family.map((g) => g.id);
  const savedKey = savedOrder.join(",");
  // The order the host dragged the family into, until it's saved. A new
  // order from the server, after a save or a change elsewhere, replaces it.
  const [dragged, setDragged] = useState({ key: savedKey, ids: savedOrder });
  const order = dragged.key === savedKey ? dragged.ids : savedOrder;
  const orderChanged = order.join(",") !== savedKey;
  const byId = new Map(family.map((g) => [g.id, g]));
  const people = order.map((id) => byId.get(id)).filter((g) => g !== undefined);
  // The family's own name, or "" for the one made from its people (events.updateFamily).
  const [familyName, setFamilyName] = useState(guest.household_name ?? "");
  const nameChanged = cleanHouseholdName(familyName) !== (guest.household_name ?? null);
  const [drafts, setDrafts] = useState<MemberDraft[]>([]);
  const typedMembers = membersToSend(drafts);
  const [limit, setLimit] = useState<number | null>(guest.max_party_size ?? null);
  const [choosingLimit, setChoosingLimit] = useState(false);
  const limitChanged = limit !== (guest.max_party_size ?? null);
  const limitOptions = familyLimitOptions(family.length, guest.max_party_size, MAX_PARTY_SIZE_LIMIT);
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const [everyone, setEveryone] = useState<RsvpStatus | null>(null);
  // A request to join is approved or declined, never set by hand.
  const answerable = family.filter((g) => !isRequest(g.rsvp_status));
  const rsvpChanged = rsvpOpen && everyone !== null && answerable.some((g) => g.rsvp_status !== everyone);
  const changed = typedMembers.length > 0 || orderChanged || nameChanged || limitChanged || rsvpChanged;
  const [busy, setBusy] = useState<"save" | "family" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const leave = useUnsavedChangesWarning(changed);
  const close = () => {
    leave();
    router.back();
  };

  async function attempt(key: "save" | "family", work: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  function save() {
    const badEmail = typedMembers.find((m) => m.email && !isEmail(m.email));
    if (badEmail) {
      setError(`${badEmail.name}'s email doesn't look right.`);
      return;
    }
    attempt("save", async () => {
      if (typedMembers.length > 0) {
        await run("events.addToFamily", eventId, guest.id, typedMembers.map(({ id: _id, ...person }) => person));
      }
      if (nameChanged || orderChanged) {
        await run("events.updateFamily", eventId, guest.id, {
          ...(nameChanged ? { name: cleanHouseholdName(familyName) } : {}),
          ...(orderChanged ? { order } : {}),
        });
      }
      if (limitChanged) {
        // The family's limit is saved on everyone in it (familyLimit).
        await run("events.updateEventGuest", eventId, guest.id, {
          name: guest.name,
          email: guest.email,
          phone: guest.phone ?? null,
          maxPartySize: limit,
          kid: Boolean(guest.is_kid),
        });
      }
      if (rsvpChanged) {
        // Only people whose answer changes, so the others keep the day they replied.
        for (const person of answerable.filter((g) => g.rsvp_status !== everyone)) {
          await run("events.setGuestRsvp", eventId, person.id, everyone);
        }
      }
      haptic("success");
      close();
    });
  }

  function takeOut(personId: string) {
    attempt("family", async () => {
      await run("events.leaveFamily", eventId, personId);
      haptic("success");
      // With this guest out, or only one person left, there's no family here to edit.
      if (personId === guest.id || family.length <= 2) close();
    });
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: "Edit family",
          headerRight: () => (
            <Button title="Save" size="small" loading={busy === "save"} disabled={busy !== null || !changed} onPress={save} />
          ),
        }}
      />
      <KeyboardScrollView
        // The family card drags people inside the page (FamilyCard), which
        // needs this kind of scroll view.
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
        <FamilyCard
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
            <ValueRow
              // Short, so the value fits beside it. The sheet asks the website's whole question.
              label="Can add more"
              value={limitOptions.find((o) => o.limit === limit)?.label ?? "Nobody else"}
              onPress={() => setChoosingLimit(true)}
            />
          }
        />
        <RsvpChange
          label="Everyone’s RSVP"
          spoken={answerCounts(family, RSVP_LABELS)}
          summary={
            <Text variant="footnote" tone="secondary">
              {answerCounts(family, RSVP_LABELS)}
            </Text>
          }
          open={rsvpOpen}
          onOpen={() => setRsvpOpen(true)}
          onKeep={() => {
            setRsvpOpen(false);
            setEveryone(null);
          }}
          value={everyone}
          onChange={setEveryone}
          options={EVERYONE_CHOICES}
          hint={`Gives all ${answerable.length} the same answer, in place of their own. They aren’t emailed.`}
        />
      </KeyboardScrollView>

      <ChoiceSheet
        visible={choosingLimit}
        onClose={() => setChoosingLimit(false)}
        title="Can the family add more people?"
        choices={limitOptions.map((option) => ({
          key: String(option.limit),
          label: option.label,
          selected: option.limit === limit,
          onPress: () => setLimit(option.limit),
        }))}
      />
    </>
  );
}
