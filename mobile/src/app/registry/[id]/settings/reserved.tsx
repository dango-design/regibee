// Reserved gifts: how long a reservation holds an item, and whether the
// owner sees what's been reserved. Each saves as soon as it changes, as on
// the website's Settings page.

import { useState } from "react";
import { View } from "react-native";

import { GIFT_HOLD_CHOICES, giftHoldHours, holdLength, readReservationPrivacy } from "@shared/gifts";

import { ChoiceSheet } from "@/components/choice-sheet";
import { ListSettingsScreen, SaveNote, useSaveStatus } from "@/components/list-settings";
import { NavRow } from "@/components/nav-row";
import { Divider, Section, SwitchRow, Text } from "@/components/ui";
import { useSaveGiftHold, useSaveReservationPrivacy } from "@/lib/settings-data";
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
  const save = useSaveReservationPrivacy(r.id);
  const status = useSaveStatus();
  // A list kept for a child always shows what's been reserved, so hiding is off for it.
  const [hide, setHide] = useState(privacy.hide_reservations === true && !privacy.for_child);
  const [forChild, setForChild] = useState(Boolean(privacy.for_child));
  const isPersonal = r.registry_type === "personal";

  async function change(next: { hide: boolean; forChild: boolean }) {
    const before = { hide, forChild };
    setHide(next.hide);
    setForChild(next.forChild);
    const ok = await status.run(() => save.mutateAsync({ hide: next.forChild ? false : next.hide, forChild: next.forChild }));
    if (!ok) {
      setHide(before.hide);
      setForChild(before.forChild);
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600", marginLeft: 4 }}>
        What&apos;s been reserved
      </Text>
      {isOwner ? (
        <>
          <Section>
            {/* Off and greyed out while the list is kept for a child, as on the website. */}
            <View style={{ opacity: forChild ? 0.45 : 1 }} pointerEvents={forChild ? "none" : "auto"}>
              <SwitchRow
                label="Hide what's been reserved from me"
                description={`You won't see what's reserved or get gift emails. Guests and co-managers still do.${
                  privacy.hide_reservations_source === "exchange" ? " Turned on when you added this list to a gift exchange." : ""
                }`}
                value={hide && !forChild}
                disabled={forChild || status.saving}
                onValueChange={(on) => void change({ hide: on, forChild })}
              />
            </View>
            {isPersonal ? (
              <>
                <Divider inset={spacing.lg} />
                <SwitchRow
                  label="I keep this list for my child"
                  description="You always see what's reserved, even in a gift exchange."
                  value={forChild}
                  disabled={status.saving}
                  onValueChange={(on) => void change({ hide, forChild: on })}
                />
              </>
            ) : null}
          </Section>
          <SaveNote note={status.note} error={status.error} />
        </>
      ) : (
        <Text variant="footnote" tone="secondary" style={{ marginLeft: 4 }}>
          {privacy.hide_reservations === true && !privacy.for_child
            ? "The owner hides what's reserved from themselves. You still see it and get gift emails."
            : "Everyone who manages this list sees what's been reserved."}
        </Text>
      )}
    </View>
  );
}
