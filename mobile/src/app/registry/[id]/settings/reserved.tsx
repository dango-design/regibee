// Reserved gifts: how long a reservation holds an item, and how much the
// owner sees of what's been reserved (@shared/gifts). Each saves as soon as
// it changes, as on the website's Settings page. Seeing more asks first,
// since gifts can't be unseen (showMoreWarning). While an event holds the
// list, the question names the event, and the event's hosts are emailed.

import { useState } from "react";
import { Alert, View } from "react-native";

import {
  eventHoldText,
  GIFT_HOLD_CHOICES,
  GIFT_VISIBILITIES,
  GIFT_VISIBILITY_TEXT,
  giftHoldHours,
  giftVisibility,
  holdLength,
  readReservationPrivacy,
  showMoreWarning,
  showsMore,
  type GiftVisibility,
} from "@shared/gifts";

import { ChoiceSheet } from "@/components/choice-sheet";
import { ListSettingsScreen, SaveNote, useSaveStatus } from "@/components/list-settings";
import { NavRow } from "@/components/nav-row";
import { Divider, Section, SwitchRow, Text } from "@/components/ui";
import { useGiftVisibility, useSaveGiftHold, useSaveReservationPrivacy, useSetGiftVisibility } from "@/lib/settings-data";
import { spacing } from "@/lib/theme";
import type { RegistryDetail } from "@/lib/types";

export default function ReservedGiftsScreen() {
  return (
    <ListSettingsScreen title="Reserved gifts">
      {(detail) => (
        <>
          <GiftHold detail={detail} />
          <WhatsReserved detail={detail} />
        </>
      )}
    </ListSettingsScreen>
  );
}

function GiftHold({ detail }: { detail: RegistryDetail }) {
  const r = detail.registry;
  const save = useSaveGiftHold(r.id);
  const status = useSaveStatus();
  const [hours, setHours] = useState(giftHoldHours((r.settings ?? {}) as Record<string, unknown>));
  const [open, setOpen] = useState(false);

  async function choose(next: number) {
    if (next === hours) return;
    const before = hours;
    setHours(next);
    const ok = await status.run(() => save.mutateAsync(next));
    if (!ok) setHours(before);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Section>
        <NavRow icon="clock" label="Hold a reserved gift for" detail={holdLength(hours)} onPress={() => setOpen(true)} />
      </Section>
      <SaveNote
        note={status.note ?? "If the guest doesn't say they bought it by then, it goes back on the list."}
        error={status.error}
      />
      <ChoiceSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Hold a reserved gift for"
        choices={GIFT_HOLD_CHOICES.map((choice) => ({
          key: String(choice),
          label: holdLength(choice),
          selected: choice === hours,
          onPress: () => void choose(choice),
        }))}
      />
    </View>
  );
}

function WhatsReserved({ detail }: { detail: RegistryDetail }) {
  const r = detail.registry;
  const isOwner = detail.role === "owner";
  const privacy = readReservationPrivacy(r.settings);
  const saveChild = useSaveReservationPrivacy(r.id);
  const saveLevel = useSetGiftVisibility(r.id);
  const state = useGiftVisibility(r.id);
  const status = useSaveStatus();
  const [level, setLevel] = useState<GiftVisibility>(giftVisibility(r.settings));
  const [forChild, setForChild] = useState(Boolean(privacy.for_child));
  const [picking, setPicking] = useState(false);
  const isPersonal = r.registry_type === "personal";
  const hold = forChild ? null : (state.data?.hold ?? null);
  const text = hold ? eventHoldText(hold.events, hold.before) : null;

  async function save(next: GiftVisibility, confirmed: boolean) {
    const before = level;
    setLevel(next);
    let ask = false;
    const ok = await status.run(async () => {
      const result = await saveLevel.mutateAsync({ level: next, confirmed });
      ask = Boolean(result && "needsConfirm" in result && result.needsConfirm);
    });
    if (!ok || ask) setLevel(before);
    if (ask) warn(next);
  }

  // The website's warning (ReservationPrivacyCard), as an alert.
  function warn(next: GiftVisibility) {
    if (!text) return;
    Alert.alert(text.warning.title, text.warning.body.join("\n\n"), [
      { text: text.warning.keep, style: "cancel" },
      { text: next === "full" ? "Show everything" : "Show what's been gifted", onPress: () => void save(next, true) },
    ]);
  }

  // Seeing more with no event holding the list, as the website asks.
  function askShowMore(next: GiftVisibility, then: () => void) {
    const warning = showMoreWarning(level, next);
    Alert.alert(warning.title, warning.body.join("\n\n"), [
      { text: warning.keep, style: "cancel" },
      { text: warning.confirm, onPress: then },
    ]);
  }

  function choose(next: GiftVisibility) {
    if (next === level) return;
    if (hold && next !== "hidden" && !hold.overridden) return warn(next);
    if (showsMore(level, next)) return askShowMore(next, () => void save(next, Boolean(hold?.overridden)));
    void save(next, Boolean(hold?.overridden));
  }

  function chooseForChild(on: boolean) {
    // Turning it on shows everything, so it asks first like choosing Everything.
    if (on && level !== "full") return askShowMore("full", () => void changeForChild(true));
    void changeForChild(on);
  }

  async function changeForChild(on: boolean) {
    const before = forChild;
    setForChild(on);
    const ok = await status.run(() => saveChild.mutateAsync({ hide: on ? false : level !== "full", forChild: on }));
    if (!ok) setForChild(before);
    else if (on) setLevel("full");
  }

  const shown = forChild ? "full" : level;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600", marginLeft: 4 }}>
        What&apos;s been reserved
      </Text>
      {isOwner ? (
        <>
          {text ? (
            <Text variant="footnote" tone="secondary" style={{ marginLeft: 4 }}>
              {hold?.overridden ? `You chose to see gifts during ${hold.events.map((e) => e.title).join(" and ")}.` : text.line}
            </Text>
          ) : null}
          <Section>
            {/* Greyed out while the list is managed for someone else, as on the website. */}
            <View style={{ opacity: forChild ? 0.45 : 1 }} pointerEvents={forChild ? "none" : "auto"}>
              <NavRow
                icon="eyeSlash"
                label="What you see"
                detail={GIFT_VISIBILITY_TEXT[shown].label}
                onPress={() => setPicking(true)}
              />
            </View>
            {isPersonal ? (
              <>
                <Divider inset={spacing.lg} />
                <SwitchRow
                  label="I manage this list for someone else"
                  description="You always see what's reserved, even during an event."
                  value={forChild}
                  disabled={status.saving}
                  onValueChange={chooseForChild}
                />
              </>
            ) : null}
          </Section>
          <SaveNote note={status.note ?? "Guests and co-managers always see it all."} error={status.error} />
          <ChoiceSheet
            visible={picking}
            onClose={() => setPicking(false)}
            title="What you see"
            choices={GIFT_VISIBILITIES.map((value) => ({
              key: value,
              label: GIFT_VISIBILITY_TEXT[value].label,
              detail: GIFT_VISIBILITY_TEXT[value].hint,
              selected: value === shown,
              onPress: () => choose(value),
            }))}
          />
        </>
      ) : (
        <Text variant="footnote" tone="secondary" style={{ marginLeft: 4 }}>
          {shown === "full"
            ? "Everyone who manages this list sees what's been reserved."
            : shown === "gifted"
              ? "The owner sees what's taken, but not who gave it. You see it all."
              : "The owner hides what's reserved from themselves. You still see it and get gift emails."}
        </Text>
      )}
    </View>
  );
}
